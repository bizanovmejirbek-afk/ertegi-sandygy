import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getAllTales, getGlossaryFor, getTale, sozdikqorUrl, warnIfNoTales } from "@/lib/content";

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
  it("getGlossaryFor sends no AI text of unverified entries to the page", async () => {
    const ugi = await getGlossaryFor((await getTale("tt-ugi-kyz"))!);
    expect(ugi["tt:сүз"]).toEqual({
      id: "tt:сүз", lemma: "сүз", people: "tt", kind: "word", kk: "сөз", uz: "", tt: "", kg: "", meaningKk: "",
      cognate: false, key: false, verified: false,
    });
    const tuzoq = (await getGlossaryFor((await getTale("uz-ur-tuqmoq"))!))["uz:тузоқ"];
    expect(tuzoq).toMatchObject({ verified: true, tt: "тозак", meaningKk: "Аң мен құсты ұстауға арналған ілмек, тор." });
  });
  it("short-version words count as referenced", async () => {
    const g = await getGlossaryFor((await getTale("kz-ur-toqpaq"))!);
    expect(g["kz:шал"]?.verified).toBe(true);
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

describe("warnIfNoTales", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  it("warns in a production build of the real content when no tale was found", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CONTENT_DIR", "");
    warnIfNoTales(0);
    expect(warn).toHaveBeenCalledOnce();
    expect(String(warn.mock.calls[0][0])).toMatch(/npm run import/);
    warnIfNoTales(3);
    vi.stubEnv("CONTENT_DIR", "tests/fixtures/none");
    warnIfNoTales(0);
    vi.stubEnv("CONTENT_DIR", "");
    vi.stubEnv("NODE_ENV", "development");
    warnIfNoTales(0);
    expect(warn).toHaveBeenCalledOnce();
  });
});
