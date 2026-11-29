import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  requireTeacher: vi.fn(),
  getTeacher: vi.fn(),
  store: null as unknown,
  teacher: { id: "t1", email: "t1@example.kz" },
}));
vi.mock("@/synyp/teacher", () => ({
  requireTeacher: m.requireTeacher,
  getTeacher: m.getTeacher,
  isAdmin: (email: string) => email === "admin@example.kz",
}));
vi.mock("@/synyp/get-store", () => ({ getStore: () => m.store }));
vi.mock("@/lib/env", async (orig) => ({
  ...(await orig<typeof import("@/lib/env")>()),
  serverEnv: () => ({ supabaseUrl: "u", publishableKey: "p", secretKey: "s", sessionSecret: "x".repeat(32), adminEmails: [] }),
}));

import { createMemoryStore } from "@/synyp/memory-store";
import { setAiLimits, SynypError } from "@/synyp/service";
import { aiUsageSummary } from "@/synyp/uki-admin";
import { setAiLimitsAction } from "@/app/mugalim/actions";
import { saveAiSettingsAction } from "@/app/admin/actions";

const fresh = () =>
  createMemoryStore({
    classes: [
      { id: "c1", teacherId: "t1", code: "ALMA-5B", name: "5Б", studentCount: 1, sessionVersion: 1 },
      { id: "c2", teacherId: "t2", code: "ALMA-6A", name: "6А", studentCount: 1, sessionVersion: 1 },
    ],
    students: [{ id: "s1", classId: "c1", number: 1, secretHash: "x" }],
  });

beforeEach(() => {
  m.store = fresh();
  m.requireTeacher.mockReset();
  m.requireTeacher.mockImplementation(async () => m.teacher);
  m.getTeacher.mockReset();
});

describe("setAiLimits (service)", () => {
  it("stores limits for the teacher's own class", async () => {
    const s = fresh();
    await setAiLimits(s, "t1", "c1", 3, 40);
    expect(await s.classById("c1")).toMatchObject({ aiStudentLimit: 3, aiClassLimit: 40 });
  });
  it("refuses another teacher's class and out-of-range values", async () => {
    const s = fresh();
    await expect(setAiLimits(s, "t1", "c2", 3, 40)).rejects.toThrow(SynypError);
    await expect(setAiLimits(s, "t1", "c1", 6, 40)).rejects.toThrow("bad-input");
    await expect(setAiLimits(s, "t1", "c1", 3, 151)).rejects.toThrow("bad-input");
    await expect(setAiLimits(s, "t1", "c1", 2.5, 40)).rejects.toThrow("bad-input");
  });
});

describe("setAiLimitsAction", () => {
  it("saves for the owner and returns the values", async () => {
    expect(await setAiLimitsAction("c1", 2, 30)).toEqual({ perStudent: 2, perClass: 30 });
  });
  it("refuses another teacher's class and bad numbers with Kazakh messages", async () => {
    expect(await setAiLimitsAction("c2", 2, 30)).toEqual({ error: "Бұл сынып сізге тиесілі емес." });
    expect(await setAiLimitsAction("c1", 9, 30)).toEqual({
      error: "Бір оқушыға 0–5, сыныпқа 0–150 сұрақ болуы керек.",
    });
  });
});

describe("aiUsageSummary", () => {
  it("counts today and this month and estimates the cost with Haiku prices", async () => {
    const s = fresh();
    const a = await s.reserveAiCall("s1", "c1", "2026-11-30");
    await s.finishAiCall(a, true, 1_000_000, 1_000_000);
    const b = await s.reserveAiCall("s1", "c1", "2026-11-02");
    await s.finishAiCall(b, true, 0, 0);
    const sum = await aiUsageSummary(s, new Date("2026-11-30T08:00:00Z"));
    expect(sum).toMatchObject({ today: 1, monthCalls: 2, input: 1_000_000, output: 1_000_000 });
    expect(sum.costUsd).toBeCloseTo(0.6, 10);
    expect(sum.settings).toEqual({ siteDailyLimit: 500, monthlyBudgetUsd: 5 });
  });
});

describe("saveAiSettingsAction", () => {
  const form = (daily: string, budget: string) => {
    const f = new FormData();
    f.set("daily", daily);
    f.set("budget", budget);
    return f;
  };
  it("refuses a non-admin and a signed-out caller", async () => {
    m.getTeacher.mockResolvedValue({ id: "t1", email: "t1@example.kz" });
    await expect(saveAiSettingsAction(null, form("100", "2"))).rejects.toThrow("forbidden");
    m.getTeacher.mockResolvedValue(null);
    await expect(saveAiSettingsAction(null, form("100", "2"))).rejects.toThrow("forbidden");
  });
  it("saves valid numbers for the admin and rejects bad ones", async () => {
    m.getTeacher.mockResolvedValue({ id: "a1", email: "admin@example.kz" });
    expect(await saveAiSettingsAction(null, form("100", "2.5"))).toEqual({ ok: true, message: "Сақталды." });
    expect(await (m.store as ReturnType<typeof fresh>).aiSettings()).toEqual({ siteDailyLimit: 100, monthlyBudgetUsd: 2.5 });
    expect(await saveAiSettingsAction(null, form("-1", "2"))).toEqual({
      ok: false, message: "Сандарды тексеріңіз: шек — 0 не одан көп бүтін сан, бюджет — 0 не одан көп.",
    });
  });
});
