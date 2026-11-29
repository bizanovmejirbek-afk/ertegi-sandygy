import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GlossarySchema, type Glossary, type GlossaryEntry, type People } from "../src/content/schema";
import { OPTION_COUNT, TEST_VERSION, TestFileSchema, type TestFile, type TestQuestion } from "../src/content/test-schema";
import { isMain } from "./lib/is-main";

// Builds the frozen pre/post test from the glossary, without AI (plan decision): 12 key words,
// 4 per people uz/tt/kg, three kinds of question. Deterministic: the same glossary gives the same file.
//
//   npm run test:build                 → content/tests/v1.json (refuses to overwrite)
//   npm run test:build -- --force      → overwrite: ONLY before any class has taken this version
//   CONTENT_DIR=… reads <CONTENT_DIR>/glossary.json; the output path stays relative to the repo root.

const QUESTIONS = 12;
const TARGETS: readonly Exclude<People, "kz">[] = ["uz", "tt", "kg"];
const PER_PEOPLE = QUESTIONS / TARGETS.length;

/** «Өзбекше» at the start of a sentence; lowercased inside one. */
const ADVERB: Record<Exclude<People, "kz">, string> = { uz: "Өзбекше", tt: "Татарша", kg: "Қырғызша" };

const norm = (s: string) => s.trim().toLowerCase();
/** Plain code-point order: the same on every machine and locale. */
const byCode = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** FNV-1a of a string: the seed of one question's choices. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a small seeded generator, so the file never depends on Math.random. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: readonly T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Text a child may see as a word or an option: not empty, no Latin letter (mixed-script data such as
 * «бermоқ»), not capitalized (a name such as «Айсулу» is not vocabulary).
 */
const plain = (s: string) => {
  const t = s.trim();
  return t !== "" && !/[A-Za-z]/.test(t) && t[0] === t[0].toLowerCase();
};

/** One written word: no space and no hyphen («он пұттық», «аяқ киім», «қазы-қарта» are left out). */
const oneWord = (s: string) => !/[\s\-‐-―]/.test(s.trim());

/** A verified single word with plain, one-word text on both sides. */
const isWord = (e: GlossaryEntry) =>
  e.verified && e.kind === "word" && plain(e.lemma) && plain(e.kk) && oneWord(e.lemma) && oneWord(e.kk);

/** A word the test may ask: its Kazakh equivalent is not the same word. */
const usable = (e: GlossaryEntry) => isWord(e) && norm(e.lemma) !== norm(e.kk);

/** sha256(id) in hex: a fixed order that spreads over the vocabulary (not the start of the alphabet). */
const spread = (id: string) => createHash("sha256").update(id).digest("hex");
const bySpread = (a: GlossaryEntry, b: GlossaryEntry) => byCode(spread(a.id), spread(b.id)) || byCode(a.id, b.id);

const COGNATES = 2;

/**
 * The 12 entries. Per people: 2 cognates and 2 non-cognates, each group by sha256(id), alternating
 * cognate / non-cognate. A people short in one group takes the rest from its other group; a people
 * still short of 4 is filled from the other peoples' leftovers in turn.
 */
function pick(entries: GlossaryEntry[]): GlossaryEntry[] {
  const chosen: GlossaryEntry[] = [];
  const left: GlossaryEntry[][] = [];
  for (const p of TARGETS) {
    const mine = entries.filter((e) => e.people === p && e.key && usable(e));
    const cog = mine.filter((e) => e.cognate).sort(bySpread);
    const non = mine.filter((e) => !e.cognate).sort(bySpread);
    const nc = Math.min(cog.length, Math.max(COGNATES, PER_PEOPLE - non.length));
    const nn = Math.min(non.length, PER_PEOPLE - nc);
    const c = cog.slice(0, nc);
    const n = non.slice(0, nn);
    for (let i = 0; i < Math.max(c.length, n.length); i++) {
      if (c[i]) chosen.push(c[i]);
      if (n[i]) chosen.push(n[i]);
    }
    left.push([...cog.slice(nc), ...non.slice(nn)].sort(bySpread));
  }
  while (chosen.length < QUESTIONS && left.some((l) => l.length > 0)) {
    for (const l of left) if (chosen.length < QUESTIONS && l.length > 0) chosen.push(l.shift()!);
  }
  if (chosen.length < QUESTIONS) {
    throw new Error(`The glossary has ${chosen.length} usable key words; the test needs ${QUESTIONS}.`);
  }
  return chosen;
}

type Kind = 1 | 2 | 3;

const first = (s: string) => norm(s)[0];
const letters = (s: string) => [...s.trim()].length;

/**
 * The right answer plus 3 distinct distractors from `pool`: first words sharing the answer's first
 * letter, then words of similar length (±2 letters), then any (each tier seeded), in a seeded order.
 * A word that starts with the answer or is the start of it («жеңге» / «жеңгелік») is never a
 * distractor: a child could not tell which one is meant.
 */
function options(right: string, pool: string[], seed: string): { options: string[]; answer: number } {
  const rand = rng(hash(seed));
  const r = right.trim();
  const words = [...new Set(pool.map((s) => s.trim()))].sort(byCode);
  const tiers = [
    words.filter((w) => first(w) === first(r)),
    words.filter((w) => first(w) !== first(r) && Math.abs(letters(w) - letters(r)) <= 2),
    words.filter((w) => first(w) !== first(r) && Math.abs(letters(w) - letters(r)) > 2),
  ];
  const seen = new Set([norm(r)]);
  const wrong: string[] = [];
  for (const tier of tiers) {
    for (const w of shuffle(tier, rand)) {
      if (wrong.length === OPTION_COUNT - 1) break;
      if (seen.has(norm(w))) continue;
      if (norm(w).startsWith(norm(r)) || norm(r).startsWith(norm(w))) continue;
      seen.add(norm(w));
      wrong.push(w);
    }
  }
  if (wrong.length < OPTION_COUNT - 1) throw new Error(`Not enough distinct options for «${r}» (${seed}).`);
  const answer = Math.floor(rand() * OPTION_COUNT);
  const out = [...wrong];
  out.splice(answer, 0, r);
  return { options: out, answer };
}

function question(e: GlossaryEntry, kind: Kind, id: string, words: GlossaryEntry[]): TestQuestion {
  const people = e.people as Exclude<People, "kz">;
  const lemma = e.lemma.trim();
  const kk = e.kk.trim();
  if (kind === 2) {
    // Kazakh word → the word in that language; wrong options are other words of the same language,
    // never one that also means this Kazakh word.
    const pool = words.filter((w) => w.people === people && norm(w.kk) !== norm(kk)).map((w) => w.lemma);
    return { id, text: `Қазақша *${kk}* ${ADVERB[people].toLowerCase()} қалай?`, ...options(lemma, pool, id) };
  }
  // Kazakh options; never the Kazakh word of another entry with this same spelling (a homonym).
  const homonyms = new Set(words.filter((w) => w.people === people && norm(w.lemma) === norm(lemma)).map((w) => norm(w.kk)));
  const pool = words.map((w) => w.kk).filter((k) => !homonyms.has(norm(k)));
  const text =
    kind === 1 ? `${ADVERB[people]} *${lemma}* қазақша қалай?` : `${ADVERB[people]} *${lemma}* қай қазақ сөзіне ұқсас?`;
  return { id, text, ...options(kk, pool, id) };
}

/** Cognates take kinds 3, 1, 3, 2 in turn; non-cognates 1, 2 in turn (never «қай қазақ сөзіне ұқсас?»). */
const COGNATE_KINDS: readonly Kind[] = [3, 1, 3, 2];
const OTHER_KINDS: readonly Kind[] = [1, 2];

/** The test file for `version`. */
export function buildTest(glossary: Glossary, version: string = TEST_VERSION): TestFile {
  const entries = Object.values(glossary).sort((a, b) => byCode(a.id, b.id));
  // Options come from verified single words with plain text.
  const words = entries.filter(isWord);
  let c = 0;
  let n = 0;
  const questions = pick(entries).map((e, i) => {
    const kind = e.cognate ? COGNATE_KINDS[c++ % COGNATE_KINDS.length] : OTHER_KINDS[n++ % OTHER_KINDS.length];
    return question(e, kind, `${version}-${String(i + 1).padStart(2, "0")}`, words);
  });
  return TestFileSchema.parse({ version, questions });
}

function contentDir(): string {
  const custom = process.env.CONTENT_DIR;
  return custom ? path.resolve(process.cwd(), custom) : path.join(process.cwd(), "content");
}

/** CLI: [--out <dir>] [--force]. Throws (nothing written) when the version file exists without --force. */
export async function main(args: string[] = process.argv.slice(2), log: (s: string) => void = console.log) {
  const force = args.includes("--force");
  const o = args.indexOf("--out");
  const outDir = path.resolve(process.cwd(), o >= 0 && args[o + 1] ? args[o + 1] : path.join("content", "tests"));
  const file = path.join(outDir, `${TEST_VERSION}.json`);
  if (existsSync(file) && !force) {
    throw new Error(
      `${file} already exists. A test version is frozen once a class has taken it; ` +
        `use --force only if no class has taken ${TEST_VERSION} yet, else make a new version.`,
    );
  }
  const glossaryFile = path.join(contentDir(), "glossary.json");
  const glossary = GlossarySchema.parse(JSON.parse(await readFile(glossaryFile, "utf8")));
  const test = buildTest(glossary, TEST_VERSION);
  await mkdir(outDir, { recursive: true });
  await writeFile(file, `${JSON.stringify(test, null, 2)}\n`, "utf8");
  log(`${file}: ${test.questions.length} questions (${TEST_VERSION}) from ${glossaryFile}`);
}

if (isMain(import.meta.url)) {
  main().then(
    () => process.exit(0),
    (e) => {
      console.error(e instanceof Error ? e.message : e);
      process.exit(1);
    },
  );
}
