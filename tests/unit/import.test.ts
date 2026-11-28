import { describe, it, expect } from "vitest";
import { tokenize } from "../../src/content/tokenize";
import type { Glossary } from "../../src/content/schema";
import type { ReviewedTale } from "../../scripts/review/read";
import { buildTale, validateContent } from "../../scripts/import";

const entry = (id: string, verified = true) => ({
  id, lemma: id.split(":")[1], people: "kg" as const, kind: "word" as const,
  kk: "сөз", uz: "", tt: "", kg: "сөз", meaningKk: "мағына", cognate: true, key: true, verified,
});
const glossary: Glossary = { "kg:бир": entry("kg:бир"), "kg:жок": entry("kg:жок") };

const tok = (text: string) => tokenize(text).map((t) => (t.w ? { ...t, lemmaId: "kg:бир" } : t));
function reviewed(over: Partial<ReviewedTale> = {}): ReviewedTale {
  const p0 = "Бир бар экен.";
  const p1 = "Бир жок экен.";
  return {
    slug: "kg-a", people: "kg", title: "А", titleKk: "А", readingMinutes: 1, shortVerified: false,
    paragraphs: [
      { text: p0, tokens: tok(p0), kk: "Бар екен.", kkVerified: true },
      { text: p1, tokens: tok(p1), kk: "Жоқ екен.", kkVerified: false },
    ],
    short: ["Қысқа."], units: [], hidden: [], secrets: [], quiz: [], know: [], fixes: [],
    ...over,
  };
}

describe("buildTale", () => {
  it("keeps kk only for verified paragraphs", () => {
    const t = buildTale(reviewed());
    expect(t.paragraphs[0].kk).toBe("Бар екен.");
    expect(t.paragraphs[1].kk).toBeUndefined();
  });
  it("drops unverified short, tokenizes verified short", () => {
    expect(buildTale(reviewed()).short).toBeUndefined();
    const t = buildTale(reviewed({ shortVerified: true }));
    expect(t.short?.[0].tokens.filter((x) => x.w)).toHaveLength(1);
  });
  it("keeps only verified quiz/hidden/secrets/know", () => {
    const t = buildTale(reviewed({
      quiz: [
        { id: "q0", q: "?", options: ["a", "b"], answer: 0, verified: true },
        { id: "q1", q: "?", options: ["a", "b"], answer: 1, verified: false },
      ],
      hidden: [{ id: "h0", para: 0, after: 0, icon: "x", nameKk: "x", verified: false }],
      know: [{ query: "q", textKk: "t", image: "/i.jpg", credit: "c", verified: true }],
    }));
    expect(t.quiz).toHaveLength(1);
    expect(t.hidden).toHaveLength(0);
    expect(t.know).toEqual([{ image: "/i.jpg", credit: "c", textKk: "t" }]);
  });
  it("re-tokenizes when the text differs from the tokens", () => {
    const r = reviewed();
    r.paragraphs[0] = { ...r.paragraphs[0], text: "Бир жок экен." };
    const t = buildTale(r);
    expect(t.paragraphs[0].tokens.map((x) => x.t).join("")).toBe("Бир жок экен.");
    expect(t.paragraphs[0].tokens.every((x) => !x.lemmaId)).toBe(true);
  });
});

describe("validateContent", () => {
  const twin = (slug: string, twinOf?: string) => buildTale(reviewed({ slug, twinOf }));
  it("accepts a valid set", () => {
    expect(validateContent([twin("kg-a", "kg-b"), twin("kg-b", "kg-a")], glossary)).toEqual([]);
  });
  it("flags a secret to a missing tale", () => {
    const t = buildTale(reviewed({ secrets: [{ id: "s0", para: 0, after: 0, toSlug: "xx-missing", verified: true }] }));
    expect(validateContent([t], glossary).join("\n")).toContain("xx-missing");
  });
  it("flags asymmetric twinOf", () => {
    const errs = validateContent([twin("kg-a", "kg-b"), twin("kg-b")], glossary);
    expect(errs.length).toBeGreaterThan(0);
  });
  it("flags unknown lemmaId with slug and paragraph", () => {
    const r = reviewed();
    r.paragraphs[1].tokens = r.paragraphs[1].tokens.map((x) => (x.w ? { ...x, lemmaId: "kg:нет" } : x));
    const errs = validateContent([buildTale(r)], glossary);
    expect(errs.some((e) => e.includes("kg-a") && e.includes("kg:нет") && e.includes("2"))).toBe(true);
  });
  it("flags duplicate slugs and bad unit/hidden positions", () => {
    const a = buildTale(reviewed({
      hidden: [{ id: "h0", para: 0, after: 1, icon: "x", nameKk: "x", verified: true }], // token 1 is a space
      units: [{ id: "u0", para: 1, from: 0, to: 99, lemmaId: "kg:бир" }],
    }));
    const errs = validateContent([a, buildTale(reviewed())], glossary);
    expect(errs.some((e) => e.includes("kg-a") && /қайталан|duplicate/i.test(e))).toBe(true);
    expect(errs.some((e) => e.includes("h0"))).toBe(true);
    expect(errs.some((e) => e.includes("u0"))).toBe(true);
  });
  it("flags a know card without image", () => {
    const t = buildTale(reviewed({ know: [{ query: "q", textKk: "t", image: "", credit: "", verified: true }] }));
    expect(validateContent([t], glossary).join("\n")).toContain("know card without image");
  });
});
