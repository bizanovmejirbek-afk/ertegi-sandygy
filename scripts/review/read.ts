import ExcelJS from "exceljs";
import { z } from "zod";
import {
  GlossaryEntrySchema, HiddenSchema, PeopleSchema, QuizItemSchema, SecretSchema, TokenSchema,
  type Glossary, type Token, type Unit,
} from "../../src/content/schema";
import { tokenize } from "../../src/content/tokenize";
import { DraftTaleSchema, type DraftTale } from "../prepare/prepare-tale";
import { GENERAL, KIND_HIDDEN, KIND_NAME, KIND_SECRET, PEOPLE_NAME, SHEET } from "./sheets";

/* ---------- ReviewedTale: a DraftTale plus what the team decided in Excel ---------- */

export const ReviewedTaleSchema = DraftTaleSchema.omit({
  paragraphs: true, hidden: true, secrets: true, quiz: true, know: true, fixes: true,
}).extend({
  /** Editable in «Жалпы»; the source (display) title the team settled on. */
  title: z.string(),
  /** «Атауы қазақша тексерілді»: only then does the Kazakh title reach the site. */
  titleKkVerified: z.boolean(),
  /** Editable child-facing warning (empty = none). */
  warning: z.string().optional(),
  cover: z.object({ src: z.string(), credit: z.string() }).optional(),
  shortVerified: z.boolean(),
  paragraphs: z.array(
    z.object({ text: z.string(), tokens: z.array(TokenSchema), kk: z.string().optional(), kkVerified: z.boolean() }),
  ),
  hidden: z.array(HiddenSchema.extend({ verified: z.boolean() })),
  secrets: z.array(SecretSchema.extend({ verified: z.boolean() })),
  quiz: z.array(QuizItemSchema.and(z.object({ verified: z.boolean() }))),
  know: z.array(
    z.object({ query: z.string(), textKk: z.string(), image: z.string(), credit: z.string(), verified: z.boolean() }),
  ),
  fixes: z.array(
    z.object({ para: z.number().int(), original: z.string(), fixed: z.string(), reason: z.string(), accepted: z.boolean() }),
  ),
});
export type ReviewedTale = z.infer<typeof ReviewedTaleSchema>;

/* ---------- Cell helpers (Excel gives TRUE, 1, иә, Иә, ИӘ, null, rich text ...) ---------- */

const YES_WORDS = new Set(["true", "1", "иә", "ия", "yes", "y", "да", "+", "✓", "x"]);

export function parseYes(v: unknown): boolean {
  if (v === true) return true;
  if (typeof v === "number") return v === 1;
  if (typeof v === "string") return YES_WORDS.has(v.trim().toLowerCase());
  return false;
}

export function cellText(v: ExcelJS.CellValue | undefined): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("text" in v) return cellText(v.text as ExcelJS.CellValue);
    if ("error" in v) return "";
  }
  return "";
}

/** Raw value for yes/no cells: formula results are unwrapped, rich text becomes a string. */
function cellFlag(v: ExcelJS.CellValue | undefined): unknown {
  if (v && typeof v === "object" && !(v instanceof Date) && "result" in v) return v.result;
  if (v && typeof v === "object" && !(v instanceof Date)) return cellText(v);
  return v;
}

/** Whitespace-normalised text, for comparing cells that Excel may have re-wrapped. */
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/**
 * `acceptAll` (import `--accept-all`): the team chose to publish the AI content without reviewing it.
 * An EMPTY approval cell then counts as «иә»; a cell where someone wrote «жоқ» stays a no.
 * Only approval columns use this — data flags such as «Туыс сөз» / «Негізгі» never do.
 */
export type ReadOptions = { acceptAll?: boolean };

function isBlank(v: unknown): boolean {
  return v === null || v === undefined || (typeof v === "string" && !v.trim());
}

/** An approval cell: «иә», or empty when `acceptAll` is on. */
export function parseApproved(v: unknown, acceptAll = false): boolean {
  return acceptAll && isBlank(v) ? true : parseYes(v);
}

type Row = { n: number; cell: (c: number) => string; flag: (c: number) => boolean; ok: (c: number) => boolean };

function rowsOf(ws: ExcelJS.Worksheet, acceptAll = false): Row[] {
  const out: Row[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const cell = (c: number) => cellText(row.getCell(c).value).trim();
    const flag = (c: number) => parseYes(cellFlag(row.getCell(c).value));
    const ok = (c: number) => parseApproved(cellFlag(row.getCell(c).value), acceptAll);
    out.push({ n, cell, flag, ok });
  });
  return out.filter((r) => [1, 2, 3, 4, 5, 6, 7].some((c) => r.cell(c)));
}

function sheetOf(wb: ExcelJS.Workbook, name: string, file: string, optional = false) {
  const ws = wb.getWorksheet(name);
  if (!ws && !optional) throw new Error(`Review file ${file}: sheet «${name}» is missing`);
  return ws;
}

function intCell(row: Row, c: number, what: string, sheet: string): number {
  const s = row.cell(c).replace(",", ".");
  const n = Number(s);
  if (!s || !Number.isInteger(n)) throw new Error(`«${sheet}», row ${row.n}: ${what} must be a whole number, got «${row.cell(c)}»`);
  return n;
}

/* ---------- Rejected fix: put `original` back and carry the token data over ---------- */

type Remap = { tokens: Token[]; map: (i: number) => number | null; clamp: (i: number) => number };

function retokenize(old: Token[], text: string, people: string): Remap {
  const fresh = tokenize(text);
  let pre = 0;
  while (pre < old.length && pre < fresh.length && old[pre].t === fresh[pre].t) pre++;
  let suf = 0;
  while (suf < old.length - pre && suf < fresh.length - pre && old[old.length - 1 - suf].t === fresh[fresh.length - 1 - suf].t) suf++;
  const delta = fresh.length - old.length;
  const tokens = fresh.map((t, i) => {
    if (!t.w) return t;
    if (i < pre) return { ...t, lemmaId: old[i].lemmaId };
    if (i >= fresh.length - suf) return { ...t, lemmaId: old[i - delta].lemmaId };
    return { t: t.t, w: t.w }; // changed span: no lemmaId
  }).map((t) => (t.lemmaId === undefined ? { t: t.t, w: t.w } : t));
  const changedEnd = fresh.length - suf; // first untouched token of the tail
  const map = (i: number) => (i < pre ? i : i >= old.length - suf ? i + delta : null);
  const clamp = (i: number) => {
    const m = map(i);
    if (m !== null) return m;
    for (let j = Math.min(changedEnd - 1, fresh.length - 1); j >= 0; j--) if (fresh[j].w) return j;
    return 0;
  };
  return { tokens, map, clamp };
}

/* ---------- readTaleReview ---------- */

export async function readTaleReview(file: string, draft: DraftTale, opts: ReadOptions = {}): Promise<ReviewedTale> {
  const all = opts.acceptAll ?? false;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);

  // «Жалпы»: label in column A, value in column B.
  const general = sheetOf(wb, SHEET.general, file)!;
  const gv = new Map<string, ExcelJS.Cell>();
  general.eachRow((row) => {
    const label = cellText(row.getCell(1).value).trim();
    if (label && !gv.has(label)) gv.set(label, row.getCell(2));
  });
  const gText = (label: string) => cellText(gv.get(label)?.value).trim();
  const title = gText(GENERAL.title) || draft.title;
  const titleKk = gText(GENERAL.titleKk) || draft.titleKk;
  const titleKkVerified = parseApproved(cellFlag(gv.get(GENERAL.titleKkVerified)?.value), all);
  const warning = gText(GENERAL.warning) || undefined;
  const coverSrc = gText(GENERAL.coverSrc);
  const cover = coverSrc ? { src: coverSrc, credit: gText(GENERAL.coverCredit) } : undefined;
  const shortVerified = parseApproved(cellFlag(gv.get(GENERAL.shortVerified)?.value), all);

  // «Мәтін»
  const textRows = new Map<number, Row>();
  const textSheet = sheetOf(wb, SHEET.text, file)!;
  let seq = 0;
  for (const r of rowsOf(textSheet, all)) {
    seq++;
    const n = Number(r.cell(1));
    const i = Number.isInteger(n) && n >= 1 ? n - 1 : seq - 1;
    // Rows are matched to paragraphs by number: make sure it is still the same paragraph.
    const p = draft.paragraphs[i];
    if (!p || squash(r.cell(2)) !== squash(p.text))
      throw new Error(
        `«${SHEET.text}», row ${r.n}: «Түпнұсқа» does not match paragraph ${i + 1} of the draft ` +
          `(draft changed after export — re-export the workbook)`,
      );
    textRows.set(i, r);
  }
  let paragraphs: ReviewedTale["paragraphs"] = draft.paragraphs.map((p, i) => {
    const row = textRows.get(i);
    const edited = row?.cell(3);
    return {
      text: p.text,
      tokens: p.tokens,
      ...(row ? (edited ? { kk: edited } : {}) : p.kk ? { kk: p.kk } : {}),
      kkVerified: row ? row.ok(4) : all,
    };
  });

  // «Түзетулер»: row k is the k-th fix of the draft (the export writes them in order).
  // The draft text already has every AI fix applied. A rejected fix puts «Бұрын» back; an accepted
  // fix whose «Кейін» the team edited puts the edited text in place of the AI one.
  const fixes: ReviewedTale["fixes"] = [];
  const fixSheet = sheetOf(wb, SHEET.fixes, file, true);
  const restored = new Map<number, string>();
  if (fixSheet) {
    rowsOf(fixSheet, all).forEach((r, k) => {
      const para = intCell(r, 1, "paragraph number", SHEET.fixes) - 1;
      const d = draft.fixes[k];
      if (!d || d.para !== para || squash(d.original) !== squash(r.cell(2)))
        throw new Error(
          `«${SHEET.fixes}», row ${r.n}: does not match fix ${k + 1} of the draft ` +
            `(draft changed after export — re-export the workbook)`,
        );
      const accepted = r.ok(5);
      const edited = r.cell(3);
      if (accepted && !edited && d.fixed)
        throw new Error(
          `«${SHEET.fixes}», row ${r.n}: «Кейін» is empty — write the replacement text, or write «жоқ» in «Қабылдау» to keep «Бұрын»`,
        );
      // Cells come back trimmed / re-wrapped: only a real text change counts as an edit.
      const fixed = squash(edited) === squash(d.fixed) ? d.fixed : edited;
      const target = accepted ? fixed : d.original;
      fixes.push({ para, original: d.original, fixed, reason: r.cell(4), accepted });
      if (target === d.fixed) return;
      const cur = restored.get(para) ?? paragraphs[para]?.text ?? "";
      const at = d.fixed ? cur.indexOf(d.fixed) : -1;
      if (at < 0)
        throw new Error(
          `«${SHEET.fixes}», row ${r.n}: the fixed text «${d.fixed}» is not in paragraph ${para + 1}, so the ` +
            `${accepted ? "edited «Кейін» cannot be applied" : "rejected fix cannot be undone"} ` +
            `(draft changed after export — re-export the workbook)`,
        );
      restored.set(para, cur.slice(0, at) + target + cur.slice(at + d.fixed.length));
    });
  } else {
    fixes.push(...draft.fixes.map((f) => ({ ...f, accepted: true })));
  }
  let units: Unit[] = draft.units;
  let hidden: ReviewedTale["hidden"] = [];
  let secrets: ReviewedTale["secrets"] = [];
  const remaps = new Map<number, Remap>();
  for (const [para, text] of restored) {
    const rm = retokenize(draft.paragraphs[para].tokens, text, draft.people);
    remaps.set(para, rm);
    paragraphs = paragraphs.map((q, k) => (k === para ? { ...q, text, tokens: rm.tokens } : q));
  }
  if (remaps.size) {
    units = draft.units.flatMap((u) => {
      const rm = remaps.get(u.para);
      if (!rm) return [u];
      const from = rm.map(u.from);
      const to = rm.map(u.to);
      return from === null || to === null ? [] : [{ ...u, from, to }];
    });
  }

  // «Тапсырмалар»
  const quiz: ReviewedTale["quiz"] = [];
  const quizSheet = sheetOf(wb, SHEET.quiz, file)!;
  for (const r of rowsOf(quizSheet, all)) {
    const options = r.cell(2).split("|").map((s) => s.trim()).filter(Boolean);
    const answer = intCell(r, 3, "correct answer number", SHEET.quiz) - 1;
    const parsed = QuizItemSchema.safeParse({ id: `${draft.slug}-q${quiz.length}`, q: r.cell(1), options, answer });
    if (!parsed.success || options.length < 2)
      throw new Error(`«${SHEET.quiz}», row ${r.n}: need a question, at least 2 answers and a valid correct answer number`);
    quiz.push({ ...parsed.data, verified: r.ok(4) });
  }

  // «Жасырын»
  const hiddenSheet = sheetOf(wb, SHEET.hidden, file)!;
  for (const r of rowsOf(hiddenSheet, all)) {
    const kind = r.cell(1).toLowerCase();
    const para = intCell(r, 2, "paragraph number", SHEET.hidden) - 1;
    const after = intCell(r, 3, "word number", SHEET.hidden);
    if (para < 0 || after < 0) throw new Error(`«${SHEET.hidden}», row ${r.n}: numbers must be positive`);
    // Column 4 («Сөз») is read-only and ignored.
    if (kind === KIND_HIDDEN) {
      hidden.push({ id: `${draft.slug}-h${hidden.length}`, para, after, icon: r.cell(5), nameKk: r.cell(6), verified: r.ok(7) });
    } else if (kind === KIND_SECRET) {
      secrets.push({ id: `${draft.slug}-s${secrets.length}`, para, after, toSlug: r.cell(6), verified: r.ok(7) });
    } else {
      throw new Error(`«${SHEET.hidden}», row ${r.n}: type must be «${KIND_HIDDEN}» or «${KIND_SECRET}», got «${r.cell(1)}»`);
    }
  }
  if (remaps.size) {
    const shift = <T extends { para: number; after: number }>(x: T): T => {
      const rm = remaps.get(x.para);
      return rm ? { ...x, after: rm.clamp(x.after) } : x;
    };
    hidden = hidden.map(shift);
    secrets = secrets.map(shift);
  }

  // «Біліп ал»
  const know: ReviewedTale["know"] = [];
  for (const r of rowsOf(sheetOf(wb, SHEET.know, file)!, all)) {
    know.push({ query: r.cell(1), image: r.cell(2), credit: r.cell(3), textKk: r.cell(4), verified: all && !r.cell(2) ? false : r.ok(5) });
  }

  // «Қысқа нұсқа»
  const shortRows = rowsOf(sheetOf(wb, SHEET.short, file)!).map((r) => r.cell(2)).filter(Boolean);
  const short = shortRows.length ? shortRows : undefined;

  const { paragraphs: _p, hidden: _h, secrets: _s, quiz: _q, know: _k, fixes: _f, short: _sh, title: _t, titleKk: _tk, units: _u, ...rest } = draft;
  void [_p, _h, _s, _q, _k, _f, _sh, _t, _tk, _u];
  return ReviewedTaleSchema.parse({
    ...rest,
    title,
    titleKk,
    titleKkVerified,
    ...(warning ? { warning } : {}),
    ...(cover ? { cover } : {}),
    ...(short ? { short } : {}),
    shortVerified,
    units,
    paragraphs,
    hidden,
    secrets,
    quiz,
    know,
    fixes,
  });
}

/* ---------- readGlossaryReview ---------- */

const PEOPLE_BY_NAME = new Map<string, z.infer<typeof PeopleSchema>>([
  ...Object.entries(PEOPLE_NAME).map(([c, n]) => [n.toLowerCase(), c as keyof typeof PEOPLE_NAME] as const),
  ...(["kz", "uz", "tt", "kg"] as const).map((c) => [c, c] as const),
]);
const KIND_BY_NAME = new Map<string, "word" | "phrase" | "proverb">([
  ...Object.entries(KIND_NAME).map(([c, n]) => [n, c as keyof typeof KIND_NAME] as const),
  ...(["word", "phrase", "proverb"] as const).map((c) => [c, c] as const),
]);

export async function readGlossaryReview(file: string, opts: ReadOptions = {}): Promise<Glossary> {
  const all = opts.acceptAll ?? false;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = sheetOf(wb, SHEET.glossary, file)!;
  const out: Glossary = {};
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const c = (i: number) => cellText(row.getCell(i).value).trim();
    const id = c(1);
    if (!id) return;
    const people = PEOPLE_BY_NAME.get(c(3).toLowerCase());
    const kind = KIND_BY_NAME.get(c(4).toLowerCase());
    if (!people) throw new Error(`«${SHEET.glossary}», row ${n}: unknown people «${c(3)}»`);
    if (!kind) throw new Error(`«${SHEET.glossary}», row ${n}: unknown kind «${c(4)}»`);
    const flag = (i: number) => parseYes(cellFlag(row.getCell(i).value));
    out[id] = GlossaryEntrySchema.parse({
      id,
      lemma: c(2),
      people,
      kind,
      kk: c(5),
      uz: c(6),
      tt: c(7),
      kg: c(8),
      meaningKk: c(9),
      cognate: flag(10),
      key: flag(11),
      // With --accept-all an entry still needs its Kazakh word and meaning to count as approved.
      verified: all && (!c(5) || !c(9)) ? false : parseApproved(cellFlag(row.getCell(14).value), all),
      ...(c(12) ? { grammarNote: c(12) } : {}),
      ...(c(13) ? { proverbKk: c(13) } : {}),
    });
  });
  return out;
}
