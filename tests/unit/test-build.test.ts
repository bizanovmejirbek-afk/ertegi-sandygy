import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Glossary, GlossaryEntry, People } from "../../src/content/schema";
import { TestFileSchema } from "../../src/content/test-schema";
import { buildTest, main } from "../../scripts/test-build";

// A small fixture glossary (never the real one): uz and tt have 5 usable key entries, kg only 2.
const e = (
  people: People,
  lemma: string,
  kk: string,
  over: Partial<GlossaryEntry> = {},
): GlossaryEntry => ({
  id: `${people}:${lemma}`, lemma, people, kind: "word", kk, uz: "", tt: "", kg: "", meaningKk: "",
  cognate: true, key: true, verified: true, ...over,
});
const LIST: GlossaryEntry[] = [
  e("uz", "тулки", "түлкі"),
  e("uz", "бўри", "қасқыр", { cognate: false }),
  e("uz", "лайлак", "лайлақ"),
  e("uz", "келмоқ", "келу"),
  e("uz", "сув", "су"),
  e("uz", "дўст", "дос", { cognate: false }),
  e("uz", "нон", "нан", { key: false }),
  e("uz", "ош", "ас", { key: false }),
  e("uz", "тоғ", "тау", { verified: false }),
  e("uz", "сўз", "сөз", { kind: "phrase" }),
  e("uz", "Алпомиш", "Алпамыс"), // a name: never asked, never an option
  e("uz", "бermоқ", "беру", { key: false }), // mixed Latin letters in the data: never an option
  e("uz", "бермоқ", "Берік", { key: false }),
  e("tt", "төлке", "түлкі"),
  e("tt", "су", "су"), // the same word in Kazakh: not a question
  e("tt", "бүре", "қасқыр"),
  e("tt", "ат", "жылқы"),
  e("tt", "ипи", "нан"),
  e("tt", "тау", "тау", { key: false }),
  e("tt", "кеше", "адам", { cognate: false }),
  e("tt", "бала", "бала", { key: false }),
  e("tt", "кыз", "қыз", { key: false }),
  e("kg", "түлкү", "түлкі"),
  e("kg", "булак", "бұлақ"),
  e("kg", "жылкы", "жылқы", { key: false }),
  e("kg", "нан", "нан", { key: false }),
  e("kg", "тоо", "тау", { key: false }),
  e("kg", "бөрү", "қасқыр", { key: false }),
  e("kz", "бүркіт", "бүркіт"),
  e("kz", "қараторғай", "қараторғай", { key: false }),
  // uz cognates that come first by id but last by sha256(id): the order must not be alphabetical.
  e("uz", "баланд", "биік"),
  e("uz", "бош", "бас"),
  // non-cognates: the test asks 2 per people
  e("tt", "кибет", "дүкен", { cognate: false }),
  e("kg", "чоң", "үлкен", { cognate: false }),
  e("kg", "тез", "жылдам", { cognate: false }),
  // a space or a hyphen in either word: never asked, never an option
  e("uz", "оқсоқол", "ақ сақал"),
  e("tt", "ак-кош", "аққу"),
  e("kz", "аяқ", "аяқ киім", { key: false }),
  e("kz", "қазы", "қазы-қарта", { key: false }),
  // more Kazakh words, so that distractors can share the answer's first letter
  ...["сүт", "сән", "сақ", "сарай", "келін", "кітап", "кеме", "ақын", "ағаш", "ана", "қала", "қой", "қақпа",
    "дала", "дән", "дауыс", "адал", "бал", "бет", "бие", "тас", "тон", "ту", "ыдыс", "жел", "жер", "жау",
    "үй", "үкі", "үн", "ер", "ел", "ет"].map((k) => e("kz", k, k, { key: false })),
];
const GLOSSARY: Glossary = Object.fromEntries(LIST.map((x) => [x.id, x]));
const norm = (s: string) => s.trim().toLowerCase();
const word = (text: string) => /\*([^*]+)\*/.exec(text)![1];

describe("buildTest", () => {
  const t = buildTest(GLOSSARY, "v1");

  it("12 questions, 4 distinct options each, the answer among them, valid against the schema", () => {
    expect(t.version).toBe("v1");
    expect(t.questions).toHaveLength(12);
    expect(TestFileSchema.safeParse(t).success).toBe(true);
    expect(new Set(t.questions.map((q) => q.id)).size).toBe(12);
    for (const q of t.questions) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options.map(norm)).size).toBe(4);
      expect(q.answer).toBeGreaterThanOrEqual(0);
      expect(q.answer).toBeLessThan(4);
    }
  });

  it("is deterministic (same glossary, same file; entry order in the file does not matter)", () => {
    const reversed: Glossary = Object.fromEntries([...LIST].reverse().map((x) => [x.id, x]));
    expect(buildTest(GLOSSARY, "v1")).toEqual(t);
    expect(buildTest(reversed, "v1")).toEqual(t);
  });

  it("per people 2 cognates + 2 non-cognates in sha256(id) order; only key + verified one-word entries whose word differs from kk", () => {
    // uz cognates by sha256(id): сув 5a8c…, тулки 79c2…, (келмоқ b137…, лайлак d592…, баланд e849…, бош f52d…);
    // uz non-cognates: бўри 0bcb…, дўст 5a9e…. Cognate and non-cognate alternate.
    const right = t.questions.map((q) => q.options[q.answer]);
    expect(right).toEqual(["су", "қасқыр", "түлкі", "дўст", "жылқы", "дүкен", "бүре", "кеше", "бұлақ", "жылдам", "түлкі", "чоң"]);
    const all = t.questions.map((q) => word(q.text));
    for (const w of ["нон", "ош", "тоғ", "сўз", "су", "тау", "оқсоқол", "ак-кош"]) expect(all).not.toContain(w);
  });

  it("6 non-cognate questions, asked only as kind 1 or 2", () => {
    // kind 1 stars the lemma; kind 2 has the lemma as its answer
    const non = new Set(LIST.filter((x) => !x.cognate).map((x) => x.lemma));
    const nonQs = t.questions.filter((q) => non.has(word(q.text)) || non.has(q.options[q.answer]));
    expect(nonQs).toHaveLength(6);
    for (const q of nonQs) expect(q.text).not.toContain("қай қазақ сөзіне ұқсас?");
    expect(t.questions.filter((q) => q.text.endsWith("қай қазақ сөзіне ұқсас?"))).toHaveLength(3);
  });

  it("question kinds and their exact Kazakh text", () => {
    const texts = t.questions.map((q) => q.text);
    expect(texts).toEqual([
      "Өзбекше *сув* қай қазақ сөзіне ұқсас?",
      "Өзбекше *бўри* қазақша қалай?",
      "Өзбекше *тулки* қазақша қалай?",
      "Қазақша *дос* өзбекше қалай?",
      "Татарша *ат* қай қазақ сөзіне ұқсас?",
      "Татарша *кибет* қазақша қалай?",
      "Қазақша *қасқыр* татарша қалай?",
      "Қазақша *адам* татарша қалай?",
      "Қырғызша *булак* қай қазақ сөзіне ұқсас?",
      "Қырғызша *тез* қазақша қалай?",
      "Қырғызша *түлкү* қазақша қалай?",
      "Қазақша *үлкен* қырғызша қалай?",
    ]);
  });

  it("no option or asked word contains a space or a hyphen", () => {
    for (const q of t.questions) for (const w of [word(q.text), ...q.options]) expect(w).not.toMatch(/[\s-]/);
  });

  it("no distractor starts with the answer or is the start of it («жеңге» / «жеңгелік»)", () => {
    // Crowd every answer's first-letter tier with longer and shorter forms of the answer itself.
    const extra = t.questions.flatMap((q) => {
      const a = q.options[q.answer];
      const forms = ["лік", "лер", "лар", "шы", "сыз", "ғы"].map((s) => a + s);
      if ([...a].length > 2) forms.push(a.slice(0, -1));
      const people = /Қазақша/.test(q.text) ? (/өзбекше/.test(q.text) ? "uz" : /татарша/.test(q.text) ? "tt" : "kg") : "kz";
      return forms.map((f) => e(people, f, people === "kz" ? f : `${f}қ`, { key: false }));
    });
    const crowded = buildTest({ ...GLOSSARY, ...Object.fromEntries(extra.map((x) => [x.id, x])) }, "v1");
    let checked = 0;
    for (const q of crowded.questions) {
      const a = norm(q.options[q.answer]);
      for (const [i, o] of q.options.entries()) {
        if (i === q.answer) continue;
        checked++;
        expect(norm(o).startsWith(a) || a.startsWith(norm(o)), `${q.id}: «${o}» vs «${a}»`).toBe(false);
      }
    }
    expect(checked).toBe(36);
  });

  it("distractors prefer the answer's first letter", () => {
    let shared = 0;
    let total = 0;
    for (const q of t.questions) {
      const a = q.options[q.answer];
      for (const [i, o] of q.options.entries()) {
        if (i === q.answer) continue;
        total++;
        if (o[0].toLowerCase() === a[0].toLowerCase()) shared++;
      }
    }
    expect(total).toBe(36);
    expect(shared).toBeGreaterThan(total / 2);
    // where the pool has enough such words, all 3 share it
    const q1 = t.questions[0];
    expect(q1.options.every((o) => o.startsWith("с"))).toBe(true);
  });

  it("Kazakh options for kinds 1 and 3, target-language options for kind 2", () => {
    const kkWords = new Set(LIST.map((x) => norm(x.kk)));
    for (const q of t.questions) {
      if (q.text.startsWith("Қазақша *")) {
        const people = q.text.includes("өзбекше") ? "uz" : q.text.includes("татарша") ? "tt" : "kg";
        const pool = new Set(LIST.filter((x) => x.people === people).map((x) => norm(x.lemma)));
        for (const o of q.options) expect(pool.has(norm(o))).toBe(true);
      } else for (const o of q.options) expect(kkWords.has(norm(o))).toBe(true);
    }
  });

  it("a people with fewer than 4 entries is filled from the others", () => {
    // Without the kg non-cognates kg has only 2 words: the next uz word (келмоқ), then the next tt word (төлке).
    const fewer: Glossary = Object.fromEntries(LIST.filter((x) => x.lemma !== "чоң" && x.lemma !== "тез").map((x) => [x.id, x]));
    const f = buildTest(fewer, "v1");
    expect(f.questions).toHaveLength(12);
    expect(f.questions.filter((q) => /Қырғызша|қырғызша/.test(q.text))).toHaveLength(2);
    expect(f.questions.slice(10).map((q) => q.text)).toEqual([
      "Өзбекше *келмоқ* қай қазақ сөзіне ұқсас?",
      "Қазақша *түлкі* татарша қалай?",
    ]);
  });

  it("the selection is not simply the alphabetically-first ids", () => {
    const asked = new Set(t.questions.slice(0, 4).map((q) => q.options[q.answer]));
    // By id the first uz cognates would be баланд and бош; by sha256(id) they are not among the 4.
    expect(asked.has("биік") || asked.has("баланд")).toBe(false);
    expect(asked.has("бас") || asked.has("бош")).toBe(false);
  });

  it("names (capital letter) and words with Latin letters are never asked or offered", () => {
    const all = t.questions.flatMap((q) => [word(q.text), ...q.options]);
    for (const w of ["Алпомиш", "Алпамыс", "бermоқ", "Берік"]) expect(all).not.toContain(w);
  });

  it("throws when fewer than 12 entries can be used", () => {
    const small: Glossary = Object.fromEntries(LIST.slice(0, 8).map((x) => [x.id, x]));
    expect(() => buildTest(small, "v1")).toThrow(/12/);
  });
});

describe("main", () => {
  const saved = process.env.CONTENT_DIR;
  afterEach(() => {
    if (saved === undefined) delete process.env.CONTENT_DIR;
    else process.env.CONTENT_DIR = saved;
  });

  function dirs() {
    const content = mkdtempSync(path.join(tmpdir(), "tb-content-"));
    writeFileSync(path.join(content, "glossary.json"), JSON.stringify(GLOSSARY));
    const out = mkdtempSync(path.join(tmpdir(), "tb-out-"));
    process.env.CONTENT_DIR = content;
    return { out, file: path.join(out, "v1.json") };
  }

  it("writes <out>/v1.json from CONTENT_DIR/glossary.json", async () => {
    const { out, file } = dirs();
    await main(["--out", out]);
    const written = JSON.parse(readFileSync(file, "utf8"));
    expect(written).toEqual(buildTest(GLOSSARY, "v1"));
  });

  it("refuses to overwrite an existing version file without --force", async () => {
    const { out, file } = dirs();
    writeFileSync(file, "{}");
    await expect(main(["--out", out])).rejects.toThrow(/v1\.json/);
    expect(readFileSync(file, "utf8")).toBe("{}");
    await main(["--out", out, "--force"]);
    expect(existsSync(file)).toBe(true);
    expect(JSON.parse(readFileSync(file, "utf8")).questions).toHaveLength(12);
  });
});
