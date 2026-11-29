import { describe, expect, it } from "vitest";
import { createMemoryStore } from "@/synyp/memory-store";

async function setup() {
  const s = createMemoryStore();
  const c = await s.insertClass(
    { teacherId: "t", code: "ALMA-5B", name: "5Б", studentCount: 2 },
    [{ number: 1, secretHash: "a" }, { number: 2, secretHash: "b" }],
  );
  const [a, b] = await s.studentsOf(c.id);
  return { s, c, a, b };
}
const d = (iso: string) => new Date(iso);

describe("memory store: e2e seed", () => {
  it("seeds taken tests and started readings", async () => {
    const s = createMemoryStore({
      classes: [{ id: "c1", teacherId: "t", code: "ALMA-5B", name: "5Б", studentCount: 1, sessionVersion: 1 }],
      students: [{ id: "s1", classId: "c1", number: 1, secretHash: "x" }],
      tests: [{ studentId: "s1", kind: "pre", testVersion: "v1" }],
      progress: [{ studentId: "s1", taleSlug: "uz-tale", startedAt: "2000-01-01T00:00:00Z" }],
    });
    expect((await s.testsOf("s1")).map((t) => [t.kind, t.testVersion])).toEqual([["pre", "v1"]]);
    expect(await s.saveTest("s1", "pre", "v1", [], 0, 12)).toBe(false);
    expect(await s.progressOf("s1")).toEqual([
      { taleSlug: "uz-tale", startedAt: d("2000-01-01T00:00:00Z"), readDone: false, readAt: null },
    ]);
    // A later start keeps the seeded time.
    await s.startReading("s1", "uz-tale", d("2026-11-29T10:00:00Z"));
    expect((await s.progressOf("s1"))[0].startedAt).toEqual(d("2000-01-01T00:00:00Z"));
  });
});

describe("memory store: game", () => {
  it("duplicate addPoints returns false and counts once", async () => {
    const { s, a } = await setup();
    expect(await s.addPoints(a.id, "read", "t1", 10)).toBe(true);
    expect(await s.addPoints(a.id, "read", "t1", 10)).toBe(false);
    expect(await s.pointsOf(a.id)).toBe(10);
  });

  it("pointsOf(since) ignores older rows", async () => {
    const { s, a } = await setup();
    await s.addPoints(a.id, "find", "x", 5);
    expect(await s.pointsOf(a.id, new Date(Date.now() + 1000))).toBe(0);
    expect(await s.pointsOf(a.id, new Date(Date.now() - 1000))).toBe(5);
  });

  it("classPoints lists every student, 0 when none", async () => {
    const { s, c, a, b } = await setup();
    await s.addPoints(a.id, "find", "x", 5);
    const r = await s.classPoints(c.id);
    expect(r).toHaveLength(2);
    expect(r.find((x) => x.studentId === a.id)!.points).toBe(5);
    expect(r.find((x) => x.studentId === b.id)!.points).toBe(0);
  });

  it("markLearned is true once, and only for a word in the chest", async () => {
    const { s, a } = await setup();
    expect(await s.markLearned(a.id, "w")).toBe(false);
    expect(await s.addWord(a.id, "w")).toBe(true);
    expect(await s.addWord(a.id, "w")).toBe(false);
    expect(await s.markLearned(a.id, "w")).toBe(true);
    expect(await s.markLearned(a.id, "w")).toBe(false);
    expect((await s.wordsOf(a.id))[0]).toMatchObject({ lemmaId: "w", learned: true });
  });

  it("startReading keeps the first time; markRead true once", async () => {
    const { s, a } = await setup();
    const first = await s.startReading(a.id, "tale", d("2026-01-01T00:00:00Z"));
    const second = await s.startReading(a.id, "tale", d("2026-01-02T00:00:00Z"));
    expect(second.startedAt).toEqual(first.startedAt);
    expect(await s.markRead(a.id, "tale", d("2026-01-01T00:10:00Z"))).toBe(true);
    expect(await s.markRead(a.id, "tale", d("2026-01-01T00:11:00Z"))).toBe(false);
    const p = await s.progressOf(a.id);
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ taleSlug: "tale", readDone: true });
    expect(p[0].readAt).toEqual(d("2026-01-01T00:10:00Z"));
  });

  it("duplicate saveTest returns false; classTests lists results", async () => {
    const { s, c, a } = await setup();
    expect(await s.saveTest(a.id, "pre", "v1", [1, 2], 1, 2)).toBe(true);
    expect(await s.saveTest(a.id, "pre", "v1", [0, 0], 0, 2)).toBe(false);
    expect(await s.saveTest(a.id, "post", "v1", [1, 2], 2, 2)).toBe(true);
    expect(await s.testsOf(a.id)).toHaveLength(2);
    const ct = await s.classTests(c.id);
    expect(ct).toHaveLength(2);
    expect(ct[0].studentId).toBe(a.id);
  });

  it("finds, quiz answers, badges and class badges are idempotent", async () => {
    const { s, c, a } = await setup();
    expect(await s.addFind(a.id, "hidden", "i1", "tale")).toBe(true);
    expect(await s.addFind(a.id, "hidden", "i1", "tale")).toBe(false);
    expect(await s.addFind(a.id, "secret", "i1", "tale")).toBe(true);
    expect(await s.findsOf(a.id)).toHaveLength(2);
    expect(await s.addQuizAnswer(a.id, "q1", "tale", true)).toBe(true);
    expect(await s.addQuizAnswer(a.id, "q1", "tale", false)).toBe(false);
    expect((await s.quizAnswersOf(a.id))[0].firstCorrect).toBe(true);
    expect(await s.addBadge(a.id, "zerek")).toBe(true);
    expect(await s.addBadge(a.id, "zerek")).toBe(false);
    expect(await s.badgesOf(a.id)).toHaveLength(1);
    expect(await s.classBadges(c.id)).toEqual([{ studentId: a.id, badgeId: "zerek" }]);
  });

  it("setPostTestOpen toggles the class flag (default false)", async () => {
    const { s, c } = await setup();
    expect(c.postTestOpen).toBe(false);
    await s.setPostTestOpen(c.id, true);
    expect((await s.classById(c.id))!.postTestOpen).toBe(true);
    await expect(s.setPostTestOpen("nope", true)).rejects.toThrow("not found");
  });
});
