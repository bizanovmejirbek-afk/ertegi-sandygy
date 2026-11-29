import { describe, it, expect } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ExcelJS from "exceljs";
import { tokenize } from "../../src/content/tokenize";
import type { Glossary } from "../../src/content/schema";
import type { ReviewedTale } from "../../scripts/review/read";
import type { DraftGlossary, DraftTale } from "../../scripts/prepare/prepare-tale";
import { main as exportMain } from "../../scripts/review/export";
import { buildTale, main as importMain, resolveLinks, validateContent } from "../../scripts/import";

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
    slug: "kg-a", people: "kg", title: "А", titleKk: "А қаз", titleKkVerified: false, readingMinutes: 1, shortVerified: false,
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
  it("emits titleKk only when the Kazakh title is verified", () => {
    expect(buildTale(reviewed()).titleKk).toBeUndefined();
    expect(buildTale(reviewed({ titleKkVerified: true })).titleKk).toBe("А қаз");
  });
  it("links short-version words through the full text's surface forms; unknown or ambiguous words stay plain", () => {
    const r = reviewed({ shortVerified: true, short: ["Бир жок, бар экен.", "Экен!"] });
    // «экен» is linked to two different lemmas in the full text: ambiguous, so left unlinked.
    r.paragraphs[1].tokens = r.paragraphs[1].tokens.map((x) => (x.t === "экен" ? { ...x, lemmaId: "kg:жок" } : x));
    r.paragraphs[0].tokens = r.paragraphs[0].tokens.map((x) => (x.t === "бар" ? { t: x.t, w: true } : x));
    const t = buildTale(r);
    const ids = t.short![0].tokens.filter((x) => x.w).map((x) => [x.t, x.lemmaId]);
    expect(ids).toEqual([["Бир", "kg:бир"], ["жок", "kg:бир"], ["бар", undefined], ["экен", undefined]]);
    expect(t.short![1].tokens.map((x) => x.t).join("")).toBe("Экен!");
  });
  it("re-tokenizes when the text differs from the tokens", () => {
    const r = reviewed();
    r.paragraphs[0] = { ...r.paragraphs[0], text: "Бир жок экен." };
    const t = buildTale(r);
    expect(t.paragraphs[0].tokens.map((x) => x.t).join("")).toBe("Бир жок экен.");
    expect(t.paragraphs[0].tokens.every((x) => !x.lemmaId)).toBe(true);
  });
  it("drops overlapping units from older drafts so import is not blocked", () => {
    const r = reviewed({
      units: [
        { id: "u0", para: 0, from: 0, to: 2, lemmaId: "kg:бир" },
        { id: "u1", para: 0, from: 2, to: 4, lemmaId: "kg:бир" },
      ],
    });
    expect(buildTale(r).units.map((u) => u.id)).toEqual(["u0"]);
  });
});

describe("resolveLinks (partial import)", () => {
  it("drops a twinOf or secret whose tale is not imported, with a warning", () => {
    const a = buildTale(reviewed({
      slug: "kg-a", twinOf: "kg-b",
      secrets: [
        { id: "s0", para: 0, after: 0, toSlug: "kg-b", verified: true },
        { id: "s1", para: 0, after: 0, toSlug: "kg-c", verified: true },
      ],
    }));
    const c = buildTale(reviewed({ slug: "kg-c" }));
    const { tales, warnings } = resolveLinks([a, c]);
    expect(tales[0].twinOf).toBeUndefined();
    expect(tales[0].secrets.map((s) => s.toSlug)).toEqual(["kg-c"]);
    expect(warnings).toHaveLength(2);
    expect(warnings.every((w) => w.includes("kg-a") && w.includes("kg-b"))).toBe(true);
    expect(validateContent(tales, glossary)).toEqual([]);
  });
  it("keeps links between imported tales", () => {
    const { tales, warnings } = resolveLinks([
      buildTale(reviewed({ slug: "kg-a", twinOf: "kg-b" })),
      buildTale(reviewed({ slug: "kg-b", twinOf: "kg-a" })),
    ]);
    expect(warnings).toEqual([]);
    expect(tales.map((t) => t.twinOf)).toEqual(["kg-b", "kg-a"]);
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
  it("flags a verified glossary entry without kk or meaning", () => {
    const g: Glossary = { ...glossary, "kg:жок": { ...entry("kg:жок"), kk: " " }, "kg:бар": { ...entry("kg:бар"), meaningKk: "" } };
    const errs = validateContent([buildTale(reviewed())], g);
    expect(errs.some((e) => e.includes("kg:жок") && e.includes("kk"))).toBe(true);
    expect(errs.some((e) => e.includes("kg:бар") && e.includes("meaningKk"))).toBe(true);
    const unverified: Glossary = { ...glossary, "kg:бар": { ...entry("kg:бар", false), meaningKk: "" } };
    expect(validateContent([buildTale(reviewed())], unverified)).toEqual([]);
  });
  it("flags overlapping units within a paragraph", () => {
    // buildTale already drops overlaps; validateContent stays as a safety net for hand-made content.
    const t = {
      ...buildTale(reviewed()),
      units: [
        { id: "u0", para: 0, from: 0, to: 2, lemmaId: "kg:бир" },
        { id: "u1", para: 0, from: 2, to: 4, lemmaId: "kg:бир" },
        { id: "u2", para: 1, from: 0, to: 2, lemmaId: "kg:бир" },
      ],
    };
    const errs = validateContent([t], glossary);
    expect(errs).toHaveLength(1);
    expect(errs[0]).toMatch(/u0.*u1|u1.*u0/);
  });
  it("flags a know card without image", () => {
    const t = buildTale(reviewed({ know: [{ query: "q", textKk: "t", image: "", credit: "", verified: true }] }));
    expect(validateContent([t], glossary).join("\n")).toContain("know card without image");
  });
});

/* ---------- CLI: staged tale addition and friendly errors ---------- */

const draftTale = (slug: string, text: string, lemma: string, over: Partial<DraftTale> = {}): DraftTale => ({
  slug, people: "kz", title: slug, titleKk: slug, readingMinutes: 1,
  paragraphs: [{ text, tokens: tokenize(text).map((t) => (t.w ? { ...t, lemmaId: lemma } : t)) }],
  units: [], hidden: [], secrets: [], quiz: [], know: [], fixes: [], ...over,
});
const gEntry = (id: string) => ({
  id, lemma: id.slice(3), people: "kz" as const, kind: "word" as const,
  kk: id.slice(3), uz: "", tt: "", kg: "", meaningKk: "мағына", cognate: false, key: false,
});

function tmpRoot() {
  const root = mkdtempSync(path.join(tmpdir(), "import-"));
  mkdirSync(path.join(root, "content", "draft"), { recursive: true });
  return root;
}
const writeDraft = (root: string, name: string, data: unknown) =>
  writeFileSync(path.join(root, "content", "draft", name), JSON.stringify(data));
const quiet = { log: () => {}, error: () => {} };

describe("import CLI", () => {
  it("a tale prepared later reaches the glossary workbook; the partial import drops links to tales not imported", async () => {
    const root = tmpRoot();
    // First prepare run: one tale whose twin and secret target are not prepared yet.
    writeDraft(root, "kz-a.json", draftTale("kz-a", "Шал келді.", "kz:шал", {
      twinOf: "kz-b",
      secrets: [{ id: "kz-a-s0", para: 0, after: 0, toSlug: "kz-b" }],
    }));
    writeDraft(root, "glossary.json", { "kz:шал": gEntry("kz:шал") } satisfies DraftGlossary);
    await exportMain([], root);
    // The team verifies the glossary row and the secret.
    const gFile = path.join(root, "content", "review", "glossary.xlsx");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(gFile);
    wb.getWorksheet("Сөздік")!.getRow(2).getCell(14).value = "иә";
    await wb.xlsx.writeFile(gFile);
    const tWb = new ExcelJS.Workbook();
    const tFile = path.join(root, "content", "review", "tales", "kz-a.xlsx");
    await tWb.xlsx.readFile(tFile);
    tWb.getWorksheet("Жасырын")!.getRow(2).getCell(7).value = "иә";
    await tWb.xlsx.writeFile(tFile);

    const warnings: string[] = [];
    expect(await importMain(root, { log: (s) => warnings.push(s), error: () => {} })).toBe(0);
    expect(warnings.some((w) => w.includes("twinOf") && w.includes("kz-b"))).toBe(true);
    const a = JSON.parse(readFileSync(path.join(root, "content", "tales", "kz-a.json"), "utf8"));
    expect(a.twinOf).toBeUndefined();
    expect(a.secrets).toEqual([]);

    // Second prepare run adds a tale and a glossary entry; export appends, import succeeds.
    writeDraft(root, "kz-b.json", draftTale("kz-b", "Кемпір келді.", "kz:кемпір", { twinOf: "kz-a" }));
    writeDraft(root, "glossary.json", { "kz:шал": gEntry("kz:шал"), "kz:кемпір": gEntry("kz:кемпір") });
    await exportMain([], root);
    expect(await importMain(root, quiet)).toBe(0);
    const g = JSON.parse(readFileSync(path.join(root, "content", "glossary.json"), "utf8"));
    expect(g["kz:шал"].verified).toBe(true);
    expect(g["kz:кемпір"].verified).toBe(false);
    expect(JSON.parse(readFileSync(path.join(root, "content", "tales", "kz-b.json"), "utf8")).slug).toBe("kz-b");
  });

  it("names a missing draft or glossary workbook in Kazakh and English, without a stack trace", async () => {
    const root = tmpRoot();
    writeDraft(root, "kz-a.json", draftTale("kz-a", "Шал келді.", "kz:шал"));
    writeDraft(root, "glossary.json", { "kz:шал": gEntry("kz:шал") });
    await exportMain([], root);
    const errors: string[] = [];
    const io = { log: () => {}, error: (s: string) => errors.push(s) };

    const { rmSync, renameSync } = await import("node:fs");
    const gFile = path.join(root, "content", "review", "glossary.xlsx");
    renameSync(gFile, gFile + ".bak");
    expect(await importMain(root, io)).toBe(1);
    expect(errors.join("\n")).toMatch(/glossary\.xlsx/);
    expect(errors.join("\n")).toMatch(/табылмады/);
    expect(errors.join("\n")).toMatch(/not found/);
    expect(errors.join("\n")).not.toMatch(/\n\s+at /);
    renameSync(gFile + ".bak", gFile);

    errors.length = 0;
    rmSync(path.join(root, "content", "draft", "kz-a.json"));
    expect(await importMain(root, io)).toBe(1);
    expect(errors.join("\n")).toMatch(/kz-a\.json/);
    expect(errors.join("\n")).toMatch(/табылмады/);
  });
});

describe("withCoverFile", () => {
  it("uses public/covers/<slug>.<ext> only when the workbook names no cover", async () => {
    const { withCoverFile } = await import("../../scripts/import");
    const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const path = (await import("node:path")).default;
    const pub = mkdtempSync(path.join(tmpdir(), "covers-"));
    mkdirSync(path.join(pub, "covers"));
    writeFileSync(path.join(pub, "covers", "kz-ayaz-bi.png"), "x");
    const t = { slug: "kz-ayaz-bi" } as Parameters<typeof withCoverFile>[0];
    expect(withCoverFile(t, pub).cover).toEqual({ src: "/covers/kz-ayaz-bi.png", credit: "" });
    expect(withCoverFile({ ...t, slug: "kz-other" }, pub).cover).toBeUndefined();
    const named = { ...t, cover: { src: "/x.jpg", credit: "A" } };
    expect(withCoverFile(named, pub).cover).toEqual(named.cover);
  });
});

describe("withKnowFiles", () => {
  it("fills a know card's picture from public/know/<slug>-<n>.<ext>", async () => {
    const { withKnowFiles } = await import("../../scripts/import");
    const pub = mkdtempSync(path.join(tmpdir(), "know-"));
    mkdirSync(path.join(pub, "know"));
    writeFileSync(path.join(pub, "know", "kz-ayaz-bi-2.webp"), "x");
    const card = { query: "q", textKk: "Мәтін.", image: "", credit: "", verified: false };
    const r = { slug: "kz-ayaz-bi", know: [card, card] } as unknown as Parameters<typeof withKnowFiles>[0];
    const out = withKnowFiles(r, pub, true).know;
    expect(out[0]).toEqual(card);
    expect(out[1]).toEqual({ ...card, image: "/know/kz-ayaz-bi-2.webp", credit: "ЖИ салған сурет", verified: true });
    expect(withKnowFiles(r, pub, false).know[1].verified).toBe(false);
  });
});
