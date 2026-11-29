import { describe, expect, it } from "vitest";
import { createMemoryStore } from "../../src/synyp/memory-store";

const seed = () =>
  createMemoryStore({
    classes: [
      { id: "c1", teacherId: "t1", code: "ALMA-5B", name: "5Б", studentCount: 2, sessionVersion: 1 },
      { id: "c2", teacherId: "t1", code: "ALMA-6A", name: "6А", studentCount: 1, sessionVersion: 1 },
    ],
    students: [
      { id: "s1", classId: "c1", number: 1, secretHash: "x" },
      { id: "s2", classId: "c1", number: 2, secretHash: "x" },
      { id: "s3", classId: "c2", number: 1, secretHash: "x" },
    ],
  });

describe("memory store: AI usage", () => {
  it("new classes get the default limits 5 and 150", async () => {
    const s = seed();
    expect(await s.classById("c1")).toMatchObject({ aiStudentLimit: 5, aiClassLimit: 150 });
  });

  it("counts reserved calls by student, class and day", async () => {
    const s = seed();
    await s.reserveAiCall("s1", "c1", "2026-11-30");
    const id = await s.reserveAiCall("s2", "c1", "2026-11-30");
    await s.finishAiCall(id, true, 100, 50);
    await s.reserveAiCall("s3", "c2", "2026-11-30");
    await s.reserveAiCall("s1", "c1", "2026-12-01");
    expect(await s.aiCallsCount({ studentId: "s1", day: "2026-11-30" })).toBe(1);
    expect(await s.aiCallsCount({ classId: "c1", day: "2026-11-30" })).toBe(2);
    expect(await s.aiCallsCount({ day: "2026-11-30" })).toBe(3);
  });

  it("a failed call with no tokens does not count", async () => {
    const s = seed();
    const id = await s.reserveAiCall("s1", "c1", "2026-11-30");
    await s.finishAiCall(id, false, 0, 0);
    expect(await s.aiCallsCount({ studentId: "s1", day: "2026-11-30" })).toBe(0);
  });

  it("month totals add only that month's finished calls", async () => {
    const s = seed();
    const a = await s.reserveAiCall("s1", "c1", "2026-11-30");
    await s.finishAiCall(a, true, 1000, 200);
    const b = await s.reserveAiCall("s1", "c1", "2026-11-02");
    await s.finishAiCall(b, true, 10, 20);
    const c = await s.reserveAiCall("s1", "c1", "2026-12-01");
    await s.finishAiCall(c, true, 5, 5);
    expect(await s.aiMonthTotals("2026-11-01")).toEqual({ calls: 2, input: 1010, output: 220 });
  });

  it("settings round trip with defaults 500 and 5", async () => {
    const s = seed();
    expect(await s.aiSettings()).toEqual({ siteDailyLimit: 500, monthlyBudgetUsd: 5 });
    await s.setAiSettings({ siteDailyLimit: 100, monthlyBudgetUsd: 2.5 });
    expect(await s.aiSettings()).toEqual({ siteDailyLimit: 100, monthlyBudgetUsd: 2.5 });
  });

  it("class limits are stored and out-of-range values throw", async () => {
    const s = seed();
    await s.setClassAiLimits("c1", 3, 60);
    expect(await s.classById("c1")).toMatchObject({ aiStudentLimit: 3, aiClassLimit: 60 });
    await expect(s.setClassAiLimits("c1", 6, 60)).rejects.toThrow();
    await expect(s.setClassAiLimits("c1", 3, 151)).rejects.toThrow();
    await expect(s.setClassAiLimits("nope", 1, 1)).rejects.toThrow("not found");
  });
});
