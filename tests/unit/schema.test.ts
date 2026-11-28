import { describe, it, expect } from "vitest";
import { TaleSchema, UnitSchema, QuizItemSchema } from "@/content/schema";

const tale = {
  slug: "ayaz-bi",
  people: "kz",
  title: "Аяз би",
  titleKk: "Аяз би",
  readingMinutes: 5,
  paragraphs: [{ tokens: [{ t: "Сәлем", w: true }] }],
  units: [],
  hidden: [],
  secrets: [],
  quiz: [],
  know: [],
};

describe("schema", () => {
  it("parses a minimal valid Tale", () => {
    expect(TaleSchema.safeParse(tale).success).toBe(true);
  });
  it("rejects unknown people", () => {
    expect(TaleSchema.safeParse({ ...tale, people: "xx" }).success).toBe(false);
  });
  it("rejects Unit with from > to", () => {
    const u = { id: "u1", para: 0, from: 3, to: 1, lemmaId: "l1" };
    expect(UnitSchema.safeParse(u).success).toBe(false);
    expect(UnitSchema.safeParse({ ...u, from: 1, to: 3 }).success).toBe(true);
  });
  it("rejects QuizItem answer outside options", () => {
    const q = { id: "q1", q: "?", options: ["a", "b"], answer: 2 };
    expect(QuizItemSchema.safeParse(q).success).toBe(false);
    expect(QuizItemSchema.safeParse({ ...q, answer: -1 }).success).toBe(false);
    expect(QuizItemSchema.safeParse({ ...q, answer: 1 }).success).toBe(true);
  });
});
