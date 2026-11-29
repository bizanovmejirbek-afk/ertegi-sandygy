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

  it("4 per people, cognates first in sha256(id) order, only key + verified + word entries whose word differs from kk", () => {
    const uz = t.questions.slice(0, 4).map((q) => word(q.text));
    // uz cognates by sha256(id): сув 5a8c…, тулки 79c2…, келмоқ b137…, лайлак d592…, баланд e849…, бош f52d….
    // Question 2 is kind 2, so its starred word is the Kazakh «түлкі».
    expect(uz).toEqual(["сув", "түлкі", "келмоқ", "лайлак"]);
    const lemmas = t.questions.slice(0, 4).map((q) => q.options[q.answer]);
    expect(lemmas).toEqual(["су", "тулки", "келу", "лайлақ"]);
    const all = t.questions.map((q) => word(q.text));
    for (const w of ["нон", "ош", "тоғ", "сўз", "су", "тау"]) expect(all).not.toContain(w);
  });

  it("question kinds and their exact Kazakh text", () => {
    const [q1, q2, q3] = t.questions;
    expect(q1.text).toBe("Өзбекше *сув* қазақша қалай?");
    expect(q1.options[q1.answer]).toBe("су");
    expect(q2.text).toBe("Қазақша *түлкі* өзбекше қалай?");
    expect(q2.options[q2.answer]).toBe("тулки");
    expect(q3.text).toBe("Өзбекше *келмоқ* қай қазақ сөзіне ұқсас?");
    expect(q3.options[q3.answer]).toBe("келу");
    const tt = t.questions.slice(4, 8);
    expect(tt[0].text).toMatch(/^Қазақша \*.+\* татарша қалай\?$/);
    expect(tt[1].text).toMatch(/^Татарша \*.+\* қай қазақ сөзіне ұқсас\?$/);
    const kg = t.questions.slice(8, 10);
    expect(kg[0].text).toBe("Қырғызша *булак* қай қазақ сөзіне ұқсас?");
    expect(kg[1].text).toBe("Қырғызша *түлкү* қазақша қалай?");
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
    const people = t.questions.map((q) => q.text);
    const kgCount = people.filter((x) => /Қырғызша|қырғызша/.test(x)).length;
    expect(kgCount).toBe(2);
    // The fill-ins, one from each other people in turn (uz баланд, then tt кеше), after the kg questions;
    // кеше is not a cognate, so its kind-3 slot becomes kind 1.
    const [a, b] = t.questions.slice(10);
    expect(a.text).toBe("Қазақша *биік* өзбекше қалай?");
    expect(a.options[a.answer]).toBe("баланд");
    expect(b.text).toBe("Татарша *кеше* қазақша қалай?");
    expect(b.options[b.answer]).toBe("адам");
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
