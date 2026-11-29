import { beforeAll, describe, expect, it } from "vitest";
import type { Tale } from "@/content/schema";
import { allTaleFacts, factsOf, taleFacts } from "@/synyp/tale-facts";

beforeAll(() => {
  process.env.CONTENT_DIR = "tests/fixtures/content";
});

describe("tale facts", () => {
  it("factsOf takes ids, toSlugs and answer indexes from the tale", () => {
    const tale = {
      slug: "kz-x",
      people: "kz",
      title: "X",
      readingMinutes: 3,
      twinOf: "uz-x",
      paragraphs: [],
      units: [],
      hidden: [{ id: "h1", para: 0, after: 1, icon: "🐎", nameKk: "Ат" }],
      secrets: [{ id: "s1", para: 0, after: 2, toSlug: "tt-y" }],
      quiz: [{ id: "q1", q: "?", options: ["a", "b"], answer: 1 }],
      know: [],
    } satisfies Tale;
    const f = factsOf(tale);
    expect(f).toMatchObject({ slug: "kz-x", people: "kz", readingMinutes: 3, twinOf: "uz-x", hiddenIds: ["h1"] });
    expect(f.secretIds.get("s1")).toBe("tt-y");
    expect(f.quiz.get("q1")).toBe(1);
    expect("twinOf" in factsOf({ ...tale, twinOf: undefined })).toBe(false);
  });

  it("reads tales through content.ts", async () => {
    expect(await taleFacts("nope")).toBeNull();
    expect((await taleFacts("kz-ur-toqpaq"))?.twinOf).toBe("uz-ur-tuqmoq");
    const all = await allTaleFacts();
    expect(all.map((t) => t.slug)).toContain("tt-ugi-kyz");
    expect(all.every((t) => t.secretIds instanceof Map)).toBe(true);
  });
});
