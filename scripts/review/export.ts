import ExcelJS from "exceljs";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { DraftGlossary, DraftTale } from "../prepare/prepare-tale";
import { DraftGlossarySchema, DraftTaleSchema } from "../prepare/prepare-tale";
import { isMain } from "../lib/is-main";
import {
  AI_WARNING_PREFIX, FIX_FILL, GENERAL, HEAD, KIND_HIDDEN, KIND_NAME, KIND_SECRET, PEOPLE_NAME, READ_ONLY_FONT, SHEET,
  WARNINGS, YES,
} from "./sheets";
import { cellText } from "./read";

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
  general.addRow([GENERAL.title, draft.title]);
  if (draft.titleSuggestion) {
    // Read-only: the team writes its choice into «Атауы»; this row is never read back.
    const row = general.addRow([GENERAL.titleSuggestion, draft.titleSuggestion]);
    row.getCell(2).font = READ_ONLY_FONT;
  }
  general.addRows([
    [GENERAL.titleKk, draft.titleKk],
    [GENERAL.titleKkVerified, ""],
    [GENERAL.warning, WARNINGS[draft.slug] ?? ""],
    [GENERAL.coverSrc, ""],
    [GENERAL.coverCredit, ""],
    [GENERAL.shortVerified, ""],
  ]);
  general.getColumn(1).font = { bold: true };
  for (const w of draft.warnings ?? []) {
    const row = general.addRow([`${AI_WARNING_PREFIX}${w}`]);
    row.font = READ_ONLY_FONT;
    general.mergeCells(row.number, 1, row.number, 2);
  }
  general.eachRow((row) => row.eachCell({ includeEmpty: true }, (c) => (c.alignment = { wrapText: true, vertical: "top" })));

  addSheet(wb, SHEET.text, HEAD.text, [6, 60, 60, 14], draft.paragraphs.map((p, i) => [i + 1, p.text, p.kk ?? "", ""]));

  addSheet(wb, SHEET.short, HEAD.short, [6, 100], (draft.short ?? []).map((s, i) => [i + 1, s]));

  addSheet(wb, SHEET.quiz, HEAD.quiz, [40, 50, 16, 14],
    draft.quiz.map((q) => [q.q, q.options.join(" | "), q.answer + 1, ""]));

  const wordAt = (para: number, i: number) => draft.paragraphs[para]?.tokens[i]?.t ?? "";
  const hiddenWs = addSheet(wb, SHEET.hidden, HEAD.hidden, [18, 10, 14, 18, 10, 30, 14], [
    ...draft.hidden.map((h) => [KIND_HIDDEN, h.para + 1, h.after, wordAt(h.para, h.after), h.icon, h.nameKk, ""]),
    ...draft.secrets.map((s) => [KIND_SECRET, s.para + 1, s.after, wordAt(s.para, s.after), "", s.toSlug, ""]),
  ]);
  hiddenWs.eachRow((row, n) => {
    if (n > 1) row.getCell(4).font = READ_ONLY_FONT;
  });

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

const glossaryRow = (e: DraftGlossary[string]) => [
  e.id, e.lemma, PEOPLE_NAME[e.people], KIND_NAME[e.kind], e.kk, e.uz, e.tt, e.kg,
  e.meaningKk, e.cognate ? YES : "", e.key ? YES : "", e.grammarNote ?? "", e.proverbKk ?? "", "",
];

/** Key entries first, otherwise in glossary order. */
const sortEntries = (entries: DraftGlossary[string][]) =>
  entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => Number(b.e.key) - Number(a.e.key) || a.i - b.i)
    .map((x) => x.e);

/**
 * Writes the glossary workbook. When it already exists (and no `force`), only appends rows for
 * ids that are not in it yet: rows the team has edited are never touched. Returns the number of
 * rows added (every row for a fresh workbook).
 */
export async function exportGlossary(g: DraftGlossary, file: string, opts?: ExportOptions): Promise<{ added: number }> {
  if (existsSync(file) && !opts?.force) return appendGlossary(g, file);
  mkdirSync(path.dirname(file), { recursive: true });
  const wb = new ExcelJS.Workbook();
  const entries = sortEntries(Object.values(g));
  const ws = addSheet(wb, SHEET.glossary, HEAD.glossary, [22, 18, 10, 10, 18, 18, 18, 18, 36, 8, 8, 30, 30, 12],
    entries.map(glossaryRow));
  entries.forEach((e, i) => {
    if (e.key) ws.getRow(i + 2).font = { bold: true };
  });
  await wb.xlsx.writeFile(file);
  return { added: entries.length };
}

async function appendGlossary(g: DraftGlossary, file: string): Promise<{ added: number }> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet(SHEET.glossary);
  if (!ws) throw new Error(`Review file ${file}: sheet «${SHEET.glossary}» is missing`);
  const have = new Set<string>();
  ws.eachRow((row, n) => {
    if (n > 1) have.add(cellText(row.getCell(1).value).trim());
  });
  const missing = sortEntries(Object.values(g).filter((e) => !have.has(e.id)));
  if (!missing.length) return { added: 0 };
  for (const e of missing) {
    const row = ws.addRow(glossaryRow(e));
    if (e.key) row.font = { bold: true };
    row.eachCell({ includeEmpty: true }, (c) => (c.alignment = { wrapText: true, vertical: "top" }));
  }
  await wb.xlsx.writeFile(file);
  return { added: missing.length };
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
    const rel = path.relative(root, file);
    const existed = existsSync(file);
    const { added } = await exportGlossary(g, file, { force });
    if (!existed || force) console.log(`wrote ${rel}`);
    else if (added) console.log(`${rel}: ${added} new row(s) appended, existing rows kept`);
    else console.log(`${rel}: up to date (no new glossary entries)`);
  } else {
    console.log("content/draft/glossary.json not found, glossary workbook skipped.");
  }
}

if (isMain(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
