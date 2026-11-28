import { beforeAll, describe, expect, it } from "vitest";
import { getAllTales, getGlossaryFor, getTale, sozdikqorUrl } from "@/lib/content";

beforeAll(() => {
  process.env.CONTENT_DIR = "tests/fixtures/content";
});

describe("content loaders", () => {
  it("orders tales by people then sources order", async () => {
    const slugs = (await getAllTales()).map((t) => t.slug);
    expect(slugs.indexOf("kz-ur-toqpaq")).toBeLessThan(slugs.indexOf("uz-ur-tuqmoq"));
    expect(slugs.indexOf("uz-ur-tuqmoq")).toBeLessThan(slugs.indexOf("tt-ugi-kyz"));
    expect(slugs.indexOf("kz-ur-toqpaq")).toBeLessThan(slugs.indexOf("kz-ayaz-bi-long"));
  });
  it("summaries carry hiddenCount", async () => {
    const all = await getAllTales();
    expect(typeof all[0].hiddenCount).toBe("number");
    expect((all[0] as Record<string, unknown>).paragraphs).toBeUndefined();
  });
  it("getTale returns null for unknown or unsafe slugs", async () => {
    expect(await getTale("nope")).toBeNull();
    expect(await getTale("../glossary")).toBeNull();
    expect((await getTale("uz-ur-tuqmoq"))?.slug).toBe("uz-ur-tuqmoq");
  });
  it("getGlossaryFor returns only referenced entries", async () => {
    const tale = (await getTale("uz-ur-tuqmoq"))!;
    const g = await getGlossaryFor(tale);
    expect(g["uz:тузоқ"]).toBeDefined();
    const ids = new Set<string>();
    for (const p of [...tale.paragraphs, ...(tale.short ?? [])])
      for (const t of p.tokens) if (t.lemmaId) ids.add(t.lemmaId);
    for (const u of tale.units) ids.add(u.lemmaId);
    expect(Object.keys(g).every((k) => ids.has(k))).toBe(true);
  });
  it("returns [] when tales dir is missing", async () => {
    process.env.CONTENT_DIR = "tests/fixtures/none";
    expect(await getAllTales()).toEqual([]);
    process.env.CONTENT_DIR = "tests/fixtures/content";
  });
  it("builds sozdikqor url", () => {
    expect(sozdikqorUrl("тұзақ")).toBe("https://sozdikqor.kz/search?q=%D1%82%D2%B1%D0%B7%D0%B0%D2%9B");
  });
});
