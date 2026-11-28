import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { z } from "zod";
import { tokenize } from "../../src/content/tokenize";
import type { RawTale } from "../../scripts/extract";
import { MaxTokensError, Usage, type LlmClient } from "../../scripts/prepare/llm";
import { readInput } from "../../scripts/prepare/prompts";
import {
  prepareTale,
  readingMinutes,
  DraftTaleSchema,
  type DraftGlossary,
} from "../../scripts/prepare/prepare-tale";
import { run, shouldSkip } from "../../scripts/prepare/index";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Handler = (input: any) => unknown;
type Call = { name: string; system: string; user: string; input: any };

const defaultHandlers: Record<string, Handler> = {
  fixes: () => ({ fixes: [] }),
  lemmas: (input) => ({
    paragraphs: input.paragraphs.map((p: any) => ({
      para: p.para,
      lemmas: p.words.map((w: any) => ({ index: w.index, word: w.word, lemma: w.word.toLowerCase() })),
    })),
    units: [],
  }),
  keys: (input) => ({ lemmas: input.lemmas.slice(0, 2).map((l: any) => l.lemma) }),
  glossary: (input) => ({
    entries: input.lemmas.map((l: any) => ({
      lemma: l.lemma,
      kk: `kk-${l.lemma}`,
      uz: `uz-${l.lemma}`,
      tt: `tt-${l.lemma}`,
      kg: `kg-${l.lemma}`,
      meaningKk: "Қысқа түсіндірме.",
      cognate: false,
    })),
  }),
  translations: (input) => ({
    paragraphs: input.paragraphs.map((p: any) => ({ para: p.para, kk: `аударма ${p.para}` })),
  }),
  short: () => ({ paragraphs: ["бір", "екі", "үш", "төрт", "бес", "алты"] }),
  extras: (input) => ({
    titleKk: "Қазақша атау",
    quiz: [{ q: "Сұрақ?", options: ["а", "ә", "б"], answer: 1 }],
    hidden: [{ para: 0, afterWord: input.paragraphs[0].text.split(" ")[0], icon: "🔨", nameKk: "тоқпақ" }],
    secrets: [],
    know: [{ query: "wooden mallet", textKk: "Тоқпақ — ағаш балға." }],
  }),
};

function fakeLlm(overrides: Record<string, Handler> = {}) {
  const calls: Call[] = [];
  const handlers = { ...defaultHandlers, ...overrides };
  const llm: LlmClient = {
    async parse<T>({ system, user, schema }: { system: string; user: string; schema: z.ZodType<T> }) {
      const name = schema.description ?? "";
      const handler = handlers[name];
      if (!handler) throw new Error(`no fake for schema "${name}"`);
      const input = readInput(user);
      calls.push({ name, system, user, input });
      return schema.parse(handler(input));
    },
  };
  return { llm, calls, count: (name: string) => calls.filter((c) => c.name === name).length };
}

const raw = (over: Partial<RawTale> = {}): RawTale => ({
  slug: "uz-ur-tuqmoq",
  people: "uz",
  title: "Ур, Туқмоқ!",
  paragraphs: ["Бир бор экан, бир йўқ экан.", "Чол тузоқ қўйибди."],
  ...over,
});

describe("prepareTale", () => {
  it("tokenizes every paragraph and links every word to a glossary entry", async () => {
    const { llm } = fakeLlm();
    const r = raw();
    const { draft, newEntries } = await prepareTale(r, llm, {});
    expect(draft.paragraphs.map((p) => p.text)).toEqual(r.paragraphs);
    const all = { ...newEntries };
    draft.paragraphs.forEach((p, i) => {
      expect(p.tokens.map(({ t, w }) => ({ t, w }))).toEqual(tokenize(r.paragraphs[i]));
      for (const tok of p.tokens.filter((t) => t.w)) {
        expect(tok.lemmaId).toBeDefined();
        expect(all[tok.lemmaId!]).toBeDefined();
      }
    });
    expect(newEntries["uz:тузоқ"]).toMatchObject({ id: "uz:тузоқ", lemma: "тузоқ", people: "uz", kind: "word" });
    expect(() => DraftTaleSchema.parse(draft)).not.toThrow();
    expect(draft.warnings).toBeUndefined();
  });

  it("applies Kyrgyz machine-translation fixes before tokenizing and keeps the original", async () => {
    const { llm, count } = fakeLlm({
      fixes: (input) => ({
        fixes: input.paragraphs
          .filter((p: any) => p.text.includes("сокол"))
          .map((p: any) => ({ para: p.para, original: "сокол", fixed: "шумкар", reason: "орысша сөз" })),
      }),
    });
    const r = raw({
      slug: "kg-chynybek",
      people: "kg",
      title: "Чыныбек",
      paragraphs: ["Чыныбек тоого чыкты.", "Асманда сокол учуп жүрдү."],
    });
    const { draft } = await prepareTale(r, llm, {});
    expect(count("fixes")).toBe(1);
    expect(draft.paragraphs[1].text).toBe("Асманда шумкар учуп жүрдү.");
    expect(draft.paragraphs[1].tokens.map((t) => t.t)).toContain("шумкар");
    expect(draft.fixes[0]).toMatchObject({ para: 1, fixed: "шумкар" });
    expect(draft.fixes[0].original).toContain("сокол");
  });

  it("asks for fixes only in Kyrgyz tales", async () => {
    const { llm, count } = fakeLlm();
    await prepareTale(raw(), llm, {});
    expect(count("fixes")).toBe(0);
  });

  it("makes no translation call for a Kazakh tale, but does for others", async () => {
    const kz = fakeLlm();
    const { draft } = await prepareTale(
      raw({ slug: "kz-ur-toqpaq", people: "kz", title: "Ұр, Тоқпақ!", paragraphs: ["Шал мен кемпір болыпты."] }),
      kz.llm,
      {},
    );
    expect(kz.count("translations")).toBe(0);
    expect(draft.paragraphs[0].kk).toBeUndefined();
    expect(draft.titleKk).toBe("Ұр, Тоқпақ!");
    expect(draft.twinOf).toBe("uz-ur-tuqmoq");

    const uz = fakeLlm();
    const res = await prepareTale(raw(), uz.llm, {});
    expect(uz.count("translations")).toBe(1);
    expect(res.draft.paragraphs[1].kk).toBe("аударма 1");
    expect(res.draft.twinOf).toBe("kz-ur-toqpaq");
  });

  it("makes a short version only for tales over 12,000 characters", async () => {
    const para = "Сөз ".repeat(250).trim(); // 999 chars
    const long = fakeLlm();
    const longRes = await prepareTale(raw({ paragraphs: Array(13).fill(para) }), long.llm, {});
    expect(long.count("short")).toBe(1);
    expect(longRes.draft.short).toHaveLength(6);

    const shortTale = fakeLlm();
    const shortRes = await prepareTale(raw({ paragraphs: Array(5).fill(para) }), shortTale.llm, {});
    expect(shortTale.count("short")).toBe(0);
    expect(shortRes.draft.short).toBeUndefined();
  });

  it("batches paragraphs at no more than ~3,000 characters per call", async () => {
    const para = "Сөз ".repeat(250).trim(); // 999 chars
    const { calls } = await (async () => {
      const f = fakeLlm();
      await prepareTale(raw({ paragraphs: Array(7).fill(para) }), f.llm, {});
      return f;
    })();
    for (const c of calls.filter((c) => c.name === "translations" || c.name === "lemmas")) {
      const size = c.input.paragraphs.reduce(
        (n: number, p: any) => n + (p.text ?? p.words.map((w: any) => w.word).join(" ")).length,
        0,
      );
      expect(size).toBeLessThanOrEqual(3000);
    }
    expect(calls.filter((c) => c.name === "translations").length).toBeGreaterThan(1);
  });

  it("computes readingMinutes as ceil(words / 90)", async () => {
    expect(readingMinutes(900)).toBe(10);
    expect(readingMinutes(901)).toBe(11);
    const { llm } = fakeLlm();
    const words = Array.from({ length: 9 }, () => "сөз ".repeat(100).trim());
    const { draft } = await prepareTale(raw({ paragraphs: words }), llm, {});
    expect(draft.readingMinutes).toBe(10);
  });

  it("does not request lemmas that are already in the glossary", async () => {
    const existing: DraftGlossary = {
      "uz:тузоқ": {
        id: "uz:тузоқ",
        lemma: "тузоқ",
        people: "uz",
        kind: "word",
        kk: "тұзақ",
        uz: "тузоқ",
        tt: "тозак",
        kg: "тузак",
        meaningKk: "Аң мен құсты ұстауға арналған ілмек, тор.",
        cognate: true,
        key: true,
      },
    };
    const { llm, calls } = fakeLlm();
    const { draft, newEntries } = await prepareTale(raw(), llm, existing);
    const requested = calls.filter((c) => c.name === "glossary").flatMap((c) => c.input.lemmas.map((l: any) => l.lemma));
    expect(requested).not.toContain("тузоқ");
    expect(requested).toContain("чол");
    expect(newEntries["uz:тузоқ"]).toBeUndefined();
    const tok = draft.paragraphs[1].tokens.find((t) => t.t === "тузоқ");
    expect(tok?.lemmaId).toBe("uz:тузоқ");
  });

  it("falls back to the lowercased surface form for missing lemmas and records a warning", async () => {
    const { llm } = fakeLlm({
      lemmas: (input) => ({
        paragraphs: input.paragraphs.map((p: any) => ({
          para: p.para,
          lemmas: p.words.slice(1).map((w: any) => ({ index: w.index, word: w.word, lemma: w.word.toLowerCase() })),
        })),
        units: [],
      }),
    });
    const { draft, newEntries } = await prepareTale(raw(), llm, {});
    expect(draft.paragraphs[1].tokens[0].lemmaId).toBe("uz:чол");
    expect(newEntries["uz:чол"]).toBeDefined();
    expect(draft.warnings?.some((w) => w.includes("Чол"))).toBe(true);
  });

  it("rejects lemmas whose echoed word does not match the token at that index", async () => {
    const { llm } = fakeLlm({
      lemmas: (input) => ({
        paragraphs: input.paragraphs.map((p: any) => ({
          para: p.para,
          // index shifted by one word: each lemma lands on the next word's index
          lemmas: p.words.map((w: any, i: number) => ({
            index: p.words[i + 1]?.index ?? w.index + 2,
            word: w.word,
            lemma: `l-${w.word.toLowerCase()}`,
          })),
        })),
        units: [],
      }),
    });
    const { draft } = await prepareTale(raw(), llm, {});
    const ids = draft.paragraphs[1].tokens.filter((t) => t.w).map((t) => t.lemmaId);
    expect(ids).toEqual(["uz:чол", "uz:тузоқ", "uz:қўйибди"]);
    expect(draft.warnings?.some((w) => w.includes("paragraph 1") && w.includes("тузоқ"))).toBe(true);
  });

  it("keeps valid phrase units, makes glossary entries for them and drops invalid ones", async () => {
    const { llm, calls } = fakeLlm({
      lemmas: (input) => ({
        ...defaultHandlers.lemmas(input) as object,
        units: input.paragraphs[0].para === 0
          ? [
              { para: 0, from: 0, to: 10, lemma: "Бир бор экан, бир йўқ экан", kind: "phrase" },
              { para: 0, from: 8, to: 2, lemma: "bad", kind: "phrase" },
            ]
          : [],
      }),
    });
    const { draft, newEntries } = await prepareTale(raw(), llm, {});
    expect(draft.units).toEqual([
      { id: "uz-ur-tuqmoq-u0", para: 0, from: 0, to: 10, lemmaId: "uz:бир бор экан, бир йўқ экан" },
    ]);
    expect(newEntries["uz:бир бор экан, бир йўқ экан"]).toMatchObject({ kind: "phrase" });
    expect(calls.filter((c) => c.name === "glossary").flatMap((c) => c.input.lemmas.map((l: any) => l.kind))).toContain("phrase");
    expect(draft.warnings?.length).toBe(1);
  });

  it("drops units that overlap or duplicate an earlier unit, with a warning", async () => {
    const { llm } = fakeLlm({
      lemmas: (input) => ({
        ...defaultHandlers.lemmas(input) as object,
        units: input.paragraphs[0].para === 0
          ? [
              { para: 0, from: 0, to: 10, lemma: "Бир бор экан, бир йўқ экан", kind: "phrase" },
              { para: 0, from: 0, to: 10, lemma: "Бир бор экан, бир йўқ экан", kind: "phrase" },
              { para: 0, from: 6, to: 10, lemma: "бир йўқ экан", kind: "phrase" },
            ]
          : [],
      }),
    });
    const { draft } = await prepareTale(raw(), llm, {});
    expect(draft.units.map((u) => [u.from, u.to])).toEqual([[0, 10]]);
    expect(draft.warnings?.filter((w) => w.includes("overlaps an earlier unit"))).toHaveLength(2);
  });

  it("turns extras into quiz, hidden, secrets and know with ids and token indexes", async () => {
    const { llm } = fakeLlm({
      extras: () => ({
        titleKk: "Ұр, Тоқпақ!",
        quiz: [
          { q: "Қай сөз ұқсас?", options: ["тузоқ", "тор", "қақпан"], answer: 0 },
          { q: "Қате жауап", options: ["а"], answer: 3 },
        ],
        hidden: [{ para: 1, afterWord: "тузоқ", icon: "🪤", nameKk: "тұзақ" }],
        secrets: [{ para: 0, afterWord: "экан", toSlug: "kz-ur-toqpaq" }],
        know: [{ query: "bird trap", textKk: "Тұзақ — құс ұстайтын тор." }],
      }),
    });
    const { draft } = await prepareTale(raw(), llm, {});
    expect(draft.titleKk).toBe("Ұр, Тоқпақ!");
    expect(draft.quiz).toEqual([{ id: "uz-ur-tuqmoq-q0", q: "Қай сөз ұқсас?", options: ["тузоқ", "тор", "қақпан"], answer: 0 }]);
    const tuzoqIndex = draft.paragraphs[1].tokens.findIndex((t) => t.t === "тузоқ");
    expect(draft.hidden).toEqual([{ id: "uz-ur-tuqmoq-h0", para: 1, after: tuzoqIndex, icon: "🪤", nameKk: "тұзақ" }]);
    const ekanIndex = draft.paragraphs[0].tokens.findIndex((t) => t.t === "экан");
    expect(draft.secrets).toEqual([{ id: "uz-ur-tuqmoq-s0", para: 0, after: ekanIndex, toSlug: "kz-ur-toqpaq" }]);
    expect(draft.know).toEqual([{ query: "bird trap", textKk: "Тұзақ — құс ұстайтын тор." }]);
    expect(draft.warnings?.some((w) => w.includes("quiz"))).toBe(true);
  });

  it("sends the paragraph text with the lemma words, for context", async () => {
    const { llm, calls } = fakeLlm();
    const r = raw();
    await prepareTale(r, llm, {});
    const lemmaCall = calls.find((c) => c.name === "lemmas")!;
    expect(lemmaCall.input.paragraphs.map((p: any) => p.text)).toEqual(r.paragraphs);
    expect(lemmaCall.system).toMatch(/`text`/);
  });

  it("asks to keep personal names, transliterated into Kazakh Cyrillic, in translations", async () => {
    const { llm, calls } = fakeLlm();
    await prepareTale(raw(), llm, {});
    const system = calls.find((c) => c.name === "translations")!.system;
    expect(system).toMatch(/personal names/i);
    expect(system).toMatch(/transliterat/i);
    expect(system).not.toMatch(/keep names as they are/);
  });

  it("splits a lemma batch in half when the answer hits max_tokens", async () => {
    const seen: number[][] = [];
    const { llm } = fakeLlm({
      lemmas: (input) => {
        seen.push(input.paragraphs.map((p: any) => p.para));
        if (input.paragraphs.length > 1) throw new MaxTokensError("cut");
        return defaultHandlers.lemmas(input);
      },
    });
    const { draft } = await prepareTale(raw(), llm, {});
    expect(seen).toEqual([[0, 1], [0], [1]]);
    for (const p of draft.paragraphs) for (const t of p.tokens.filter((x) => x.w)) expect(t.lemmaId).toBeDefined();
    expect(draft.warnings).toBeUndefined();
  });

  it("splits a glossary batch in half (repeatedly) when the answer hits max_tokens", async () => {
    const sizes: number[] = [];
    const { llm } = fakeLlm({
      glossary: (input) => {
        sizes.push(input.lemmas.length);
        if (input.lemmas.length > 2) throw new MaxTokensError("cut");
        return defaultHandlers.glossary(input);
      },
    });
    const { draft, newEntries } = await prepareTale(raw(), llm, {});
    expect(sizes[0]).toBeGreaterThan(2);
    expect(sizes.filter((n) => n <= 2).reduce((a, b) => a + b, 0)).toBe(sizes[0]);
    for (const p of draft.paragraphs)
      for (const t of p.tokens.filter((x) => x.w)) expect(newEntries[t.lemmaId!]?.kk).toBeTruthy();
  });

  it("splits a single long paragraph's words when its lemma answer hits max_tokens", async () => {
    const sizes: number[] = [];
    const { llm } = fakeLlm({
      lemmas: (input) => {
        const n = input.paragraphs.reduce((k: number, p: any) => k + p.words.length, 0);
        sizes.push(n);
        if (n > 3) throw new MaxTokensError("cut");
        return defaultHandlers.lemmas(input);
      },
    });
    const { draft } = await prepareTale(raw({ paragraphs: ["Бир бор экан, бир йўқ экан."] }), llm, {});
    expect(sizes).toEqual([6, 3, 3]);
    expect(draft.paragraphs[0].tokens.filter((t) => t.w).map((t) => t.lemmaId)).toEqual([
      "uz:бир", "uz:бор", "uz:экан", "uz:бир", "uz:йўқ", "uz:экан",
    ]);
    expect(draft.warnings).toBeUndefined();
  });

  it("fails with the tale and paragraph range when a half still hits max_tokens", async () => {
    const { llm } = fakeLlm({
      lemmas: () => {
        throw new MaxTokensError("cut");
      },
    });
    await expect(prepareTale(raw(), llm, {})).rejects.toThrow(/uz-ur-tuqmoq: lemmas for paragraph 1 .*max_tokens/);
  });

  it("re-requests glossary placeholders left empty by an earlier run", async () => {
    const placeholder: DraftGlossary = {
      "uz:тузоқ": {
        id: "uz:тузоқ", lemma: "тузоқ", people: "uz", kind: "word",
        kk: "", uz: "тузоқ", tt: "", kg: "", meaningKk: "", cognate: false, key: false,
      },
    };
    const { llm, calls } = fakeLlm({ keys: () => ({ lemmas: ["тузоқ"] }) });
    const { newEntries } = await prepareTale(raw(), llm, placeholder);
    const requested = calls.filter((c) => c.name === "glossary").flatMap((c) => c.input.lemmas.map((l: any) => l.lemma));
    expect(requested).toContain("тузоқ");
    expect(newEntries["uz:тузоқ"]).toMatchObject({ kk: "kk-тузоқ", key: true });
  });

  it("asks for a Kyrgyz title suggestion for kg-akyldy-kelin", async () => {
    const { llm, calls } = fakeLlm({
      fixes: (input) => ({ fixes: [], ...(input.wantTitle ? { titleSuggestion: "Акылдуу келин" } : {}) }),
    });
    const { draft } = await prepareTale(
      raw({ slug: "kg-akyldy-kelin", people: "kg", title: "Тупой джигит жана сулуу аял", paragraphs: ["Бир байдын уулу болгон."] }),
      llm,
      {},
    );
    expect(calls.find((c) => c.name === "fixes")?.input.wantTitle).toBe(true);
    expect(draft.titleSuggestion).toBe("Акылдуу келин");
  });
});

describe("run (CLI)", () => {
  it("writes the draft and merged glossary, then skips the tale on the next run", async () => {
    const rawDir = mkdtempSync(path.join(tmpdir(), "raw-"));
    const draftDir = path.join(mkdtempSync(path.join(tmpdir(), "out-")), "draft");
    writeFileSync(path.join(rawDir, "uz-ur-tuqmoq.json"), JSON.stringify(raw()));
    const f = fakeLlm();
    await run({ only: "uz-ur-tuqmoq", force: false, llm: f.llm, rawDir, draftDir, log: () => {} });
    const draftText = readFileSync(path.join(draftDir, "uz-ur-tuqmoq.json"), "utf8");
    expect(draftText.endsWith("}\n")).toBe(true);
    expect(draftText).toContain('\n  "slug": "uz-ur-tuqmoq"');
    expect(() => DraftTaleSchema.parse(JSON.parse(draftText))).not.toThrow();
    const glossary = JSON.parse(readFileSync(path.join(draftDir, "glossary.json"), "utf8"));
    expect(glossary["uz:тузоқ"]).toBeDefined();

    const callsBefore = f.calls.length;
    await run({ only: "uz-ur-tuqmoq", force: false, llm: f.llm, rawDir, draftDir, log: () => {} });
    expect(f.calls.length).toBe(callsBefore);
    await expect(run({ only: "xx-missing", force: false, llm: f.llm, rawDir, draftDir, log: () => {} })).rejects.toThrow(
      "Unknown slug",
    );
  });
});

describe("run (usage)", () => {
  it("prints a per-tale and a run token total", async () => {
    const rawDir = mkdtempSync(path.join(tmpdir(), "raw-"));
    const draftDir = path.join(mkdtempSync(path.join(tmpdir(), "out-")), "draft");
    writeFileSync(path.join(rawDir, "uz-ur-tuqmoq.json"), JSON.stringify(raw()));
    const usage = new Usage();
    const f = fakeLlm();
    const llm: LlmClient = {
      async parse(args) {
        usage.record({ label: args.schema.description ?? "", inputTokens: 1000, outputTokens: 100, cached: false });
        return f.llm.parse(args);
      },
    };
    const lines: string[] = [];
    await run({ only: "uz-ur-tuqmoq", force: false, llm, rawDir, draftDir, log: (s) => lines.push(s), usage });
    const n = f.calls.length;
    expect(lines.some((l) => l.startsWith("uz-ur-tuqmoq: usage") && l.includes(`${n} calls`))).toBe(true);
    expect(lines.at(-1)).toBe(`run total: ${n} calls (0 cached), ${(n * 1000).toLocaleString("en-US")} input + ${n * 100} output tokens`);
  });
});

describe("shouldSkip", () => {
  it("skips an existing draft unless forced", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "draft-"));
    writeFileSync(path.join(dir, "uz-ur-tuqmoq.json"), "{}\n");
    expect(shouldSkip("uz-ur-tuqmoq", false, dir)).toBe(true);
    expect(shouldSkip("uz-ur-tuqmoq", true, dir)).toBe(false);
    expect(shouldSkip("kz-ayaz-bi", false, dir)).toBe(false);
  });
});
