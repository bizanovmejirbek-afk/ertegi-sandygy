import { z } from "zod";
import {
  GlossaryEntrySchema,
  HiddenSchema,
  PeopleSchema,
  QuizItemSchema,
  SecretSchema,
  TokenSchema,
  UnitSchema,
  type Hidden,
  type People,
  type QuizItem,
  type Secret,
  type Token,
  type Unit,
} from "../../src/content/schema";
import { tokenize } from "../../src/content/tokenize";
import { dropOverlappingUnits } from "../../src/content/units";
import { SOURCES } from "../../content/sources";
import type { RawTale } from "../extract";
import { MaxTokensError, type LlmClient } from "./llm";
import * as P from "./prompts";

/* ---------- Draft shapes (consumed by the Excel review export, Task 5) ---------- */

export const DraftEntrySchema = GlossaryEntrySchema.omit({ verified: true });
export type DraftEntry = z.infer<typeof DraftEntrySchema>;
export const DraftGlossarySchema = z.record(z.string(), DraftEntrySchema);
export type DraftGlossary = Record<string, DraftEntry>;

export const DraftTaleSchema = z.object({
  slug: z.string(),
  people: PeopleSchema,
  title: z.string(),
  titleKk: z.string(),
  titleSuggestion: z.string().optional(),
  readingMinutes: z.number(),
  twinOf: z.string().optional(),
  collectorNote: z.string().optional(),
  paragraphs: z.array(z.object({ text: z.string(), tokens: z.array(TokenSchema), kk: z.string().optional() })),
  short: z.array(z.string()).optional(),
  units: z.array(UnitSchema),
  hidden: z.array(HiddenSchema),
  secrets: z.array(SecretSchema),
  quiz: z.array(QuizItemSchema),
  know: z.array(z.object({ query: z.string(), textKk: z.string() })),
  fixes: z.array(z.object({ para: z.number().int(), original: z.string(), fixed: z.string(), reason: z.string() })),
  /** Problems found while preparing (fallbacks, dropped suggestions) for the reviewers. */
  warnings: z.array(z.string()).optional(),
});
export type DraftTale = z.infer<typeof DraftTaleSchema>;

/* ---------- Constants ---------- */

export const BATCH_CHARS = 3000;
/** Lemma answers are long (one JSON object per word), so their batches are smaller. */
export const LEMMA_BATCH_CHARS = 1500;
export const GLOSSARY_BATCH = 20;
export const SHORT_VERSION_OVER = 12000;
export const WORDS_PER_MINUTE = 90;
const MEANING_MAX_WORDS = 15;
const KEY_MIN = 30;
const KEY_MAX = 40;
const SHORT_MIN = 6;
const SHORT_MAX = 10;

const TITLE_SUGGESTION_SLUG = "kg-akyldy-kelin";

export const TWINS: Record<string, string> = {
  "kz-ur-toqpaq": "uz-ur-tuqmoq",
  "uz-ur-tuqmoq": "kz-ur-toqpaq",
};

/** Secret links the spec already names (5.3); offered to Claude as preferred targets. */
export const PREFERRED_SECRETS: Record<string, string[]> = {
  "kz-ur-toqpaq": ["uz-ur-tuqmoq"],
  "uz-ur-tuqmoq": ["kz-ur-toqpaq", "uz-oltin-tarvuz"],
  "uz-oltin-tarvuz": ["uz-laylak-tulki"],
  "kz-altyn-saqa": ["tt-altyn-balyk"],
  "tt-altyn-balyk": ["tt-altyn-kanatly-kosh"],
  "kz-ayaz-bi": ["kg-umduu-karyya"],
  "kg-chynybek": ["kg-akyldy-kelin"],
};

/* ---------- Helpers ---------- */

export const lemmaId = (people: People, lemma: string) => `${people}:${lemma.trim().toLowerCase()}`;

export const readingMinutes = (wordCount: number) => Math.ceil(wordCount / WORDS_PER_MINUTE);

/** Groups consecutive paragraphs into batches of at most `max` characters (a longer paragraph goes alone). */
export function batchParagraphs(texts: string[], max: number): P.ParaText[][] {
  const batches: P.ParaText[][] = [];
  let cur: P.ParaText[] = [];
  let size = 0;
  texts.forEach((text, para) => {
    if (cur.length && size + text.length > max) {
      batches.push(cur);
      cur = [];
      size = 0;
    }
    cur.push({ para, text });
    size += text.length;
  });
  if (cur.length) batches.push(cur);
  return batches;
}

function chunk<T>(items: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n));
  return out;
}

function replaceFirst(text: string, original: string, fixed: string): string {
  const i = text.indexOf(original);
  return text.slice(0, i) + fixed + text.slice(i + original.length);
}

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

function snippet(tokens: Token[], index: number): string {
  const from = Math.max(0, index - 6);
  const to = Math.min(tokens.length, index + 7);
  return tokens.slice(from, to).map((t) => t.t).join("").replace(/\s+/g, " ").trim();
}

type LemmaInfo = { lemma: string; kind: "word" | "phrase" | "proverb"; example: string; count: number };

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** «paragraph 3» / «paragraphs 3–5», 1-based like the review workbook. */
function paraRange(paras: number[]): string {
  const a = Math.min(...paras) + 1;
  const b = Math.max(...paras) + 1;
  return a === b ? `paragraph ${a}` : `paragraphs ${a}–${b}`;
}

/** Halves of a lemma request: by paragraph, or a single paragraph's word list. */
function halves(input: P.ParaWords[]): [P.ParaWords[], P.ParaWords[]] | null {
  if (input.length > 1) {
    const mid = Math.ceil(input.length / 2);
    return [input.slice(0, mid), input.slice(mid)];
  }
  const [p] = input;
  if (!p || p.words.length < 2) return null;
  const mid = Math.ceil(p.words.length / 2);
  return [[{ ...p, words: p.words.slice(0, mid) }], [{ ...p, words: p.words.slice(mid) }]];
}

/* ---------- The pipeline ---------- */

export async function prepareTale(
  raw: RawTale,
  llm: LlmClient,
  glossary: DraftGlossary,
): Promise<{ draft: DraftTale; newEntries: DraftGlossary }> {
  const { slug, people, title } = raw;
  const warnings: string[] = [];
  /** A call whose error names the tale and what was asked. */
  const ask = async <T>(what: string, args: { system: string; user: string; schema: z.ZodType<T> }): Promise<T> => {
    try {
      return await llm.parse(args);
    } catch (e) {
      throw new Error(`${slug}: ${what}: ${message(e)}`, { cause: e });
    }
  };
  /** Lemmas of a batch; an answer cut at max_tokens is retried once as two halves. */
  const askLemmas = async (input: P.ParaWords[]) => {
    const call = (part: P.ParaWords[]) => llm.parse({ ...P.lemmasPrompt({ people, paragraphs: part }), schema: P.LemmasSchema });
    const range = paraRange(input.map((p) => p.para));
    try {
      return await call(input);
    } catch (e) {
      if (!(e instanceof MaxTokensError)) throw new Error(`${slug}: lemmas for ${range}: ${message(e)}`, { cause: e });
      const parts = halves(input);
      if (!parts) throw new Error(`${slug}: lemmas for ${range}: ${message(e)} and the request cannot be split`, { cause: e });
      const outs = [];
      for (const part of parts) {
        try {
          outs.push(await call(part));
        } catch (e2) {
          throw new Error(
            `${slug}: lemmas for ${paraRange(part.map((p) => p.para))} (half of ${range}, retried after max_tokens): ${message(e2)}`,
            { cause: e2 },
          );
        }
      }
      return { paragraphs: outs.flatMap((o) => o.paragraphs), units: outs.flatMap((o) => o.units) };
    }
  };
  const texts = [...raw.paragraphs];
  const validPara = (para: number) => Number.isInteger(para) && para >= 0 && para < texts.length;

  // 1. Kyrgyz: fix clear machine-translation errors before tokenizing.
  const fixes: DraftTale["fixes"] = [];
  let titleSuggestion: string | undefined;
  if (people === "kg") {
    const wantTitle = slug === TITLE_SUGGESTION_SLUG;
    for (const [bi, batch] of batchParagraphs(texts, BATCH_CHARS).entries()) {
      const out = await ask(`fixes for ${paraRange(batch.map((b) => b.para))}`, {
        ...P.fixesPrompt({ title, paragraphs: batch, wantTitle: wantTitle && bi === 0 }),
        schema: P.FixesSchema,
      });
      for (const f of out.fixes) {
        if (!validPara(f.para) || !f.original || !texts[f.para].includes(f.original)) {
          warnings.push(`fix skipped, «${f.original}» not found in paragraph ${f.para}`);
          continue;
        }
        texts[f.para] = replaceFirst(texts[f.para], f.original, f.fixed);
        fixes.push({ para: f.para, original: f.original, fixed: f.fixed, reason: f.reason });
      }
      if (!titleSuggestion && out.titleSuggestion?.trim()) titleSuggestion = out.titleSuggestion.trim();
    }
    if (wantTitle && !titleSuggestion) warnings.push("no title suggestion returned");
  }

  // 2. Tokens, lemmas and phrase/proverb units.
  const paragraphs: DraftTale["paragraphs"] = texts.map((text) => ({ text, tokens: tokenize(text) }));
  const lemmas = new Map<string, LemmaInfo>();
  const register = (id: string, info: Omit<LemmaInfo, "count">) => {
    const seen = lemmas.get(id);
    if (seen) seen.count++;
    else lemmas.set(id, { ...info, count: 1 });
  };
  const units: Unit[] = [];
  for (const batch of batchParagraphs(texts, LEMMA_BATCH_CHARS)) {
    const input: P.ParaWords[] = batch.map(({ para, text }) => ({
      para,
      text,
      words: paragraphs[para].tokens.flatMap((t, index) => (t.w ? [{ index, word: t.t }] : [])),
    }));
    const out = await askLemmas(input);
    const got = new Map<string, { word: string; lemma: string }>();
    for (const p of out.paragraphs)
      for (const l of p.lemmas)
        if (l.lemma.trim()) got.set(`${p.para}:${l.index}`, { word: l.word.trim(), lemma: l.lemma.trim() });
    for (const { para } of batch) {
      const missing: string[] = [];
      const mismatched: string[] = [];
      paragraphs[para].tokens.forEach((tok, index) => {
        if (!tok.w) return;
        const hit = got.get(`${para}:${index}`);
        let lemma: string;
        if (hit && hit.word.toLowerCase() === tok.t.toLowerCase()) {
          lemma = hit.lemma;
        } else {
          // Missing, or the echoed word is not the word at this index (shifted index): never mislink.
          lemma = tok.t.toLowerCase();
          if (hit) mismatched.push(`${tok.t} (got «${hit.word}»)`);
          else missing.push(tok.t);
        }
        tok.lemmaId = lemmaId(people, lemma);
        register(tok.lemmaId, { lemma, kind: "word", example: snippet(paragraphs[para].tokens, index) });
      });
      if (missing.length)
        warnings.push(`paragraph ${para}: no lemma for ${missing.length} word(s), used the word itself: ${missing.join(", ")}`);
      if (mismatched.length)
        warnings.push(
          `paragraph ${para}: lemma index did not match the word for ${mismatched.length} word(s), used the word itself: ${mismatched.join(", ")}`,
        );
    }
    const inBatch = new Set(batch.map((b) => b.para));
    for (const u of out.units) {
      const tokens = inBatch.has(u.para) ? paragraphs[u.para].tokens : undefined;
      if (!tokens || !u.lemma.trim() || u.from > u.to || !tokens[u.from]?.w || !tokens[u.to]?.w) {
        warnings.push(`unit dropped (paragraph ${u.para}, ${u.from}-${u.to}): «${u.lemma}»`);
        continue;
      }
      if (dropOverlappingUnits([...units, u]).dropped.length) {
        warnings.push(`unit dropped, overlaps an earlier unit (paragraph ${u.para}, ${u.from}-${u.to}): «${u.lemma}»`);
        continue;
      }
      const id = lemmaId(people, u.lemma);
      units.push({ id: `${slug}-u${units.length}`, para: u.para, from: u.from, to: u.to, lemmaId: id });
      register(id, { lemma: u.lemma.trim(), kind: u.kind, example: snippet(tokens, u.from) });
    }
  }

  // 3a. Key words of this tale (30-40).
  const keysOut = await ask("key words", {
    ...P.keysPrompt({
      people,
      title,
      lemmas: [...lemmas.values()].map(({ lemma, kind, count }) => ({ lemma, kind, count })),
    }),
    schema: P.KeysSchema,
  });
  const keys = new Set(keysOut.lemmas.map((l) => lemmaId(people, l)).filter((id) => lemmas.has(id)));
  if (lemmas.size >= KEY_MIN && (keys.size < KEY_MIN || keys.size > KEY_MAX))
    warnings.push(`${keys.size} key words chosen (expected ${KEY_MIN}-${KEY_MAX})`);

  // 3b. Glossary entries for lemmas the glossary does not have yet.
  // A placeholder an earlier run left empty (no `kk`) is asked for again.
  const newEntries: DraftGlossary = {};
  const requests = new Map<string, P.GlossaryRequest>();
  for (const [id, info] of lemmas)
    if (!glossary[id]?.kk) requests.set(id, { lemma: info.lemma, kind: info.kind, example: info.example, key: keys.has(id) });
  for (const id of keys) {
    const existing = glossary[id];
    if (existing && !existing.key && !requests.has(id)) newEntries[id] = { ...existing, key: true };
  }
  const askGlossary = async (ids: string[]) => {
    // An answer cut at max_tokens is split in half and asked again, down to one lemma.
    const askBatch = async (batch: string[]): Promise<z.infer<typeof P.GlossaryBatchSchema>> => {
      try {
        return await ask(`glossary (${batch.length} lemmas)`, {
          ...P.glossaryPrompt({ people, title, lemmas: batch.map((id) => requests.get(id)!) }),
          schema: P.GlossaryBatchSchema,
        });
      } catch (e) {
        const cut = e instanceof Error && e.cause instanceof MaxTokensError;
        if (!cut || batch.length < 2) throw e;
        const mid = Math.ceil(batch.length / 2);
        const [a, b] = [await askBatch(batch.slice(0, mid)), await askBatch(batch.slice(mid))];
        return { ...a, entries: [...a.entries, ...b.entries] };
      }
    };
    for (const batch of chunk(ids, GLOSSARY_BATCH)) {
      const out = await askBatch(batch);
      for (const e of out.entries) {
        const id = lemmaId(people, e.lemma);
        const req = requests.get(id);
        if (!req || newEntries[id]) continue;
        if (wordCount(e.meaningKk) > MEANING_MAX_WORDS)
          warnings.push(`meaningKk of «${req.lemma}» has more than ${MEANING_MAX_WORDS} words`);
        newEntries[id] = {
          id,
          lemma: req.lemma,
          people,
          kind: req.kind,
          kk: e.kk.trim(),
          uz: e.uz.trim(),
          tt: e.tt.trim(),
          kg: e.kg.trim(),
          meaningKk: e.meaningKk.trim(),
          cognate: e.cognate,
          key: req.key,
          ...(e.grammarNote?.trim() ? { grammarNote: e.grammarNote.trim() } : {}),
          ...(req.kind === "proverb" && e.proverbKk?.trim() ? { proverbKk: e.proverbKk.trim() } : {}),
        };
      }
    }
  };
  await askGlossary([...requests.keys()]);
  const retry = [...requests.keys()].filter((id) => !newEntries[id]);
  if (retry.length) await askGlossary(retry);
  for (const [id, req] of requests) {
    if (newEntries[id]) continue;
    warnings.push(`no glossary entry returned for «${req.lemma}», left empty`);
    newEntries[id] = {
      id,
      lemma: req.lemma,
      people,
      kind: req.kind,
      kk: "",
      uz: "",
      tt: "",
      kg: "",
      [people]: req.lemma,
      meaningKk: "",
      cognate: false,
      key: req.key,
    };
  }

  // 4. Paragraph translations into Kazakh (not for Kazakh tales).
  if (people !== "kz") {
    for (const batch of batchParagraphs(texts, BATCH_CHARS)) {
      const out = await ask(`translations for ${paraRange(batch.map((b) => b.para))}`, {
        ...P.translationsPrompt({ people, title, paragraphs: batch }),
        schema: P.TranslationsSchema,
      });
      const inBatch = new Set(batch.map((b) => b.para));
      for (const t of out.paragraphs) if (inBatch.has(t.para) && t.kk.trim()) paragraphs[t.para].kk = t.kk.trim();
      for (const { para } of batch) if (!paragraphs[para].kk) warnings.push(`paragraph ${para}: no translation returned`);
    }
  }

  // 5. Short version of long tales, in the original language.
  let short: string[] | undefined;
  if (raw.paragraphs.join("").length > SHORT_VERSION_OVER) {
    const out = await ask("short version", {
      ...P.shortPrompt({ people, title, paragraphs: texts.map((text, para) => ({ para, text })) }),
      schema: P.ShortSchema,
    });
    short = out.paragraphs.map((p) => p.trim()).filter(Boolean);
    if (short.length < SHORT_MIN || short.length > SHORT_MAX)
      warnings.push(`short version has ${short.length} paragraphs (expected ${SHORT_MIN}-${SHORT_MAX})`);
  }

  // 6. Extras.
  const preferred = PREFERRED_SECRETS[slug] ?? [];
  const targets: P.SecretTarget[] = SOURCES.flatMap((s) =>
    s.tales
      .filter((t) => t.slug !== slug)
      .map((t) => ({ slug: t.slug, people: s.people, title: t.title, preferred: preferred.includes(t.slug) })),
  );
  const extras = await ask("extras", {
    ...P.extrasPrompt({
      slug,
      people,
      title,
      titleSuggestion,
      paragraphs: texts.map((text, para) => ({ para, text })),
      targets,
    }),
    schema: P.extrasSchema(targets.map((t) => t.slug) as [string, ...string[]]),
  });

  const resolveAfter = (para: number, word: string, what: string): number | undefined => {
    if (!validPara(para)) {
      warnings.push(`${what} dropped: paragraph ${para} does not exist`);
      return undefined;
    }
    const tokens = paragraphs[para].tokens;
    const w = word.trim().toLowerCase();
    const i = tokens.findIndex((t) => t.w && t.t.toLowerCase() === w);
    if (i >= 0) return i;
    const last = tokens.map((t) => t.w).lastIndexOf(true);
    if (last < 0) {
      warnings.push(`${what} dropped: paragraph ${para} has no words`);
      return undefined;
    }
    warnings.push(`${what}: «${word}» not found in paragraph ${para}, placed after its last word`);
    return last;
  };

  let titleKk = people === "kz" ? title : extras.titleKk.trim();
  if (!titleKk) {
    warnings.push("no Kazakh title returned");
    titleKk = title;
  }
  const quiz: QuizItem[] = [];
  for (const q of extras.quiz) {
    if (!q.q.trim() || q.options.length < 2 || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) {
      warnings.push(`quiz item dropped (answer ${q.answer} of ${q.options.length} options): «${q.q}»`);
      continue;
    }
    quiz.push({ id: `${slug}-q${quiz.length}`, q: q.q.trim(), options: q.options.map((o) => o.trim()), answer: q.answer });
  }
  const hidden: Hidden[] = [];
  for (const h of extras.hidden) {
    const after = resolveAfter(h.para, h.afterWord, `hidden «${h.nameKk}»`);
    if (after === undefined) continue;
    hidden.push({ id: `${slug}-h${hidden.length}`, para: h.para, after, icon: h.icon.trim(), nameKk: h.nameKk.trim() });
  }
  const secrets: Secret[] = [];
  for (const s of extras.secrets) {
    if (s.toSlug === slug) continue;
    const after = resolveAfter(s.para, s.afterWord, `secret → ${s.toSlug}`);
    if (after === undefined) continue;
    secrets.push({ id: `${slug}-s${secrets.length}`, para: s.para, after, toSlug: s.toSlug });
  }
  const know = extras.know
    .map((k) => ({ query: k.query.trim(), textKk: k.textKk.trim() }))
    .filter((k) => k.query && k.textKk);

  const words = paragraphs.reduce((n, p) => n + p.tokens.filter((t) => t.w).length, 0);
  const draft: DraftTale = {
    slug,
    people,
    title,
    titleKk,
    ...(titleSuggestion ? { titleSuggestion } : {}),
    readingMinutes: readingMinutes(words),
    ...(TWINS[slug] ? { twinOf: TWINS[slug] } : {}),
    ...(raw.collectorNote ? { collectorNote: raw.collectorNote } : {}),
    paragraphs,
    ...(short ? { short } : {}),
    units,
    hidden,
    secrets,
    quiz,
    know,
    fixes,
    ...(warnings.length ? { warnings } : {}),
  };
  return { draft: DraftTaleSchema.parse(draft), newEntries };
}
