import { describe, it, expect, beforeAll } from "vitest";
import { extractFile } from "../../scripts/extract";
import { SOURCES } from "../../content/sources";
import type { RawTale } from "../../scripts/extract";

let tales: RawTale[] = [];
beforeAll(async () => {
  for (const spec of SOURCES) tales.push(...(await extractFile(spec.file, spec)));
}, 60000);

const get = (slug: string) => tales.find((t) => t.slug === slug)!;

describe("extractFile over the real docx files", () => {
  it("finds 20 tales, 5 per people, each slug once", () => {
    expect(tales).toHaveLength(20);
    for (const p of ["kz", "uz", "tt", "kg"])
      expect(tales.filter((t) => t.people === p)).toHaveLength(5);
    const expected = SOURCES.flatMap((s) => s.tales.map((t) => t.slug));
    for (const slug of expected) expect(tales.filter((t) => t.slug === slug)).toHaveLength(1);
  });
  it("starts the Kazakh and Uzbek tales correctly", () => {
    expect(get("kz-ur-toqpaq").paragraphs[0]).toMatch(/^Бұрынғы өткен заманда бір шал мен кемпір болыпты\./);
    expect(get("uz-ur-tuqmoq").paragraphs[0]).toMatch(/^Бир бор экан, бир йўқ экан/);
  });
  it("moves Tatar collector notes out of paragraphs", () => {
    const t = get("tt-bayansylu");
    expect(t.collectorNote).toContain("Омск өлкәсе");
    expect(t.paragraphs.some((p) => p.includes("язып алынды"))).toBe(false);
  });
  it("splits Kyrgyz lines", () => {
    expect(get("kg-chynybek").paragraphs.length).toBeGreaterThan(5);
  });
  it("has no empty paragraphs and uses display titles", () => {
    for (const t of tales) for (const p of t.paragraphs) expect(p.trim()).not.toBe("");
    expect(get("uz-oltin-tarvuz").title).toBe("Олтин Тарвуз");
    expect(get("tt-bayansylu").title).toBe("Баянсылу — Кузы Көрпә");
  });
});
