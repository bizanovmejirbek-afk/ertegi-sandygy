import ExcelJS from "exceljs";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { DraftGlossary, DraftTale } from "../prepare/prepare-tale";
import { DraftGlossarySchema, DraftTaleSchema } from "../prepare/prepare-tale";
import {
  AI_WARNING_PREFIX, FIX_FILL, GENERAL, HEAD, KIND_HIDDEN, KIND_NAME, KIND_SECRET, PEOPLE_NAME, SHEET, YES,
} from "./sheets";

export type ExportOptions = { force?: boolean };

function guard(file: string, opts?: ExportOptions) {
  if (existsSync(file) && !opts?.force) throw new Error(`Review file exists: ${file} (use --force to overwrite)`);
  mkdirSync(path.dirname(file), { recursive: true });
}

function addSheet(wb: ExcelJS.Workbook, name: string, head: readonly string[], widths: number[], rows: unknown[][]) {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.addRow([...head]);
  ws.getRow(1).font = { bold: true };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFE4D2" } };
  widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  for (const r of rows) ws.addRow(r);
  ws.eachRow((row) => row.eachCell({ includeEmpty: true }, (c) => (c.alignment = { wrapText: true, vertical: "top" })));
  return ws;
}

export async function exportTale(draft: DraftTale, file: string, opts?: ExportOptions): Promise<void> {
  guard(file, opts);
  const wb = new ExcelJS.Workbook();

  const general = wb.addWorksheet(SHEET.general);
  general.getColumn(1).width = 32;
  general.getColumn(2).width = 80;
  general.addRows([
    [GENERAL.title, draft.titleSuggestion ?? draft.title],
    [GENERAL.titleKk, draft.titleKk],
    [GENERAL.warning, ""],
    [GENERAL.coverSrc, ""],
    [GENERAL.coverCredit, ""],
    [GENERAL.shortVerified, ""],
  ]);
  general.getColumn(1).font = { bold: true };
  for (const w of draft.warnings ?? []) {
    const row = general.addRow([`${AI_WARNING_PREFIX}${w}`]);
    row.font = { italic: true, color: { argb: "FF6E5E4E" } };
    general.mergeCells(row.number, 1, row.number, 2);
  }
  general.eachRow((row) => row.eachCell({ includeEmpty: true }, (c) => (c.alignment = { wrapText: true, vertical: "top" })));

  addSheet(wb, SHEET.text, HEAD.text, [6, 60, 60, 14], draft.paragraphs.map((p, i) => [i + 1, p.text, p.kk ?? "", ""]));

  addSheet(wb, SHEET.short, HEAD.short, [6, 100], (draft.short ?? []).map((s, i) => [i + 1, s]));

  addSheet(wb, SHEET.quiz, HEAD.quiz, [40, 50, 16, 14],
    draft.quiz.map((q) => [q.q, q.options.join(" | "), q.answer + 1, ""]));

  addSheet(wb, SHEET.hidden, HEAD.hidden, [18, 10, 14, 10, 30, 14], [
    ...draft.hidden.map((h) => [KIND_HIDDEN, h.para + 1, h.after, h.icon, h.nameKk, ""]),
    ...draft.secrets.map((s) => [KIND_SECRET, s.para + 1, s.after, "", s.toSlug, ""]),
  ]);

  addSheet(wb, SHEET.know, HEAD.know, [24, 24, 30, 70, 14], draft.know.map((k) => [k.query, "", "", k.textKk, ""]));

  if (draft.people === "kg") {
    const ws = addSheet(wb, SHEET.fixes, HEAD.fixes, [10, 36, 36, 40, 12],
      draft.fixes.map((f) => [f.para + 1, f.original, f.fixed, f.reason, YES]));
    ws.eachRow((row, n) => {
      if (n === 1) return;
      row.eachCell({ includeEmpty: true }, (c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: FIX_FILL } }));
    });
  }

  await wb.xlsx.writeFile(file);
}

export async function exportGlossary(g: DraftGlossary, file: string, opts?: ExportOptions): Promise<void> {
  guard(file, opts);
  const wb = new ExcelJS.Workbook();
  const entries = Object.values(g)
    .map((e, i) => ({ e, i }))
    .sort((a, b) => Number(b.e.key) - Number(a.e.key) || a.i - b.i)
    .map((x) => x.e);
  const ws = addSheet(wb, SHEET.glossary, HEAD.glossary, [22, 18, 10, 10, 18, 18, 18, 18, 36, 8, 8, 30, 30, 12],
    entries.map((e) => [
      e.id, e.lemma, PEOPLE_NAME[e.people], KIND_NAME[e.kind], e.kk, e.uz, e.tt, e.kg,
      e.meaningKk, e.cognate ? YES : "", e.key ? YES : "", e.grammarNote ?? "", e.proverbKk ?? "", "",
    ]));
  entries.forEach((e, i) => {
    if (e.key) ws.getRow(i + 2).font = { bold: true };
  });
  await wb.xlsx.writeFile(file);
}

/* ---------- CLI: npm run review:export [-- --force] ---------- */

export async function main(argv: string[], root = process.cwd()): Promise<void> {
  const force = argv.includes("--force");
  const draftDir = path.join(root, "content", "draft");
  if (!existsSync(draftDir)) {
    console.log("content/draft/ жоқ: алдымен `npm run content:prepare` іске қосылмаған (draft folder does not exist, nothing to export).");
    return;
  }
  const out = path.join(root, "content", "review");
  const skipOrWrite = async (file: string, write: () => Promise<void>) => {
    if (existsSync(file) && !force) {
      console.log(`skip (exists, use --force to overwrite): ${path.relative(root, file)}`);
      return;
    }
    await write();
    console.log(`wrote ${path.relative(root, file)}`);
  };
  for (const f of readdirSync(draftDir).filter((n) => n.endsWith(".json") && n !== "glossary.json").sort()) {
    const draft = DraftTaleSchema.parse(JSON.parse(readFileSync(path.join(draftDir, f), "utf8")));
    const file = path.join(out, "tales", `${draft.slug}.xlsx`);
    await skipOrWrite(file, () => exportTale(draft, file, { force }));
  }
  const gPath = path.join(draftDir, "glossary.json");
  if (existsSync(gPath)) {
    const g = DraftGlossarySchema.parse(JSON.parse(readFileSync(gPath, "utf8")));
    const file = path.join(out, "glossary.xlsx");
    await skipOrWrite(file, () => exportGlossary(g, file, { force }));
  } else {
    console.log("content/draft/glossary.json not found, glossary workbook skipped.");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
