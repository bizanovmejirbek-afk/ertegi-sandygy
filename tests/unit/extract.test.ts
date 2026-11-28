import { describe, it, expect, beforeAll } from "vitest";
import { dropFootnoteSup, extractFile, splitParagraph, stripFootnoteDigits } from "../../scripts/extract";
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

  it("splits long paragraphs at sentence boundaries", () => {
    expect(get("tt-altyn-balyk").paragraphs.length).toBeGreaterThan(8);
    const single = (p: string) => p.split(/(?<=[.!?…]["»”]?)\s+/u).length === 1;
    for (const t of tales)
      for (const p of t.paragraphs) if (p.length > 1500) expect(single(p)).toBe(true);
  });
  it("splitParagraph preserves text and never splits mid-sentence", () => {
    const text = Array.from({ length: 200 }, (_, i) => `Сөйлем нөмірі ${i} бар.`).join("  ") + " «Ұр!» деді.";
    const chunks = splitParagraph(text);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join(" ")).toBe(text.replace(/\s+/g, " "));
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(900);
    expect(chunks.every((c) => /[.!?…]["»]?$/.test(c))).toBe(true);
    const longSentence = "слово ".repeat(400).trim() + ".";
    expect(splitParagraph(longSentence)).toEqual([longSentence]);
    expect(splitParagraph("қысқа.")).toEqual(["қысқа."]);
  });

  it("removes footnote digits glued into the Tatar text", () => {
    const t = get("tt-bayansylu").paragraphs.join(" ");
    expect(t).toContain("Ак кан белән кара кан булган.");
    expect(t).toContain("яу шайманнарын тагып");
    expect(t).toContain("Ач бүрегә емь булсын,");
    expect(get("tt-altyn-balyk").paragraphs.join(" ")).toContain("дию пәрие бәкәлдән җиргә керә");
    for (const tale of tales)
      for (const p of tale.paragraphs) expect(p).not.toMatch(/\p{L} ?\d{1,2}(?!\d)/u);
  });
});

describe("footnote marks", () => {
  it("drops a <sup> that holds only a 1-2 digit number", () => {
    expect(dropFootnoteSup("<p>Ак кан<sup>1</sup> белән <sup> 12 </sup>x<sup>a</sup><sup>123</sup></p>")).toBe(
      "<p>Ак кан белән x<sup>a</sup><sup>123</sup></p>",
    );
  });
  it("drops 1-2 digit numbers glued to or standing after a word", () => {
    expect(stripFootnoteDigits("Ак кан 1 белән")).toBe("Ак кан белән");
    expect(stripFootnoteDigits("шайманнарын1 тагып")).toBe("шайманнарын тагып");
    expect(stripFootnoteDigits("емь 1 булсын, - Җиңгәсе")).toBe("емь булсын, - Җиңгәсе");
    expect(stripFootnoteDigits("бәкәлдән12.")).toBe("бәкәлдән.");
    // Not footnote marks: numbered headings, years, numbers that start a sentence.
    expect(stripFootnoteDigits("2. Тазша бала")).toBe("2. Тазша бала");
    expect(stripFootnoteDigits("1925 елда")).toBe("1925 елда");
    expect(stripFootnoteDigits("Ул 1925 елда")).toBe("Ул 1925 елда");
  });
});
