import { describe, expect, it } from "vitest";
import type { Tale } from "../../src/content/schema";
import { createMemoryStore } from "../../src/synyp/memory-store";
import { almatyDay, askUki, UKI_MESSAGES, type UkiLlm } from "../../src/synyp/uki";

const tale = {
  slug: "kz-test", people: "kz", title: "Тест", readingMinutes: 1,
  paragraphs: [{ tokens: [{ t: "Бір бар екен.", w: false }] }], units: [], hidden: [], secrets: [], quiz: [], know: [],
} as unknown as Tale;

const TEXT = "Түлкі ләйлекті қонаққа шақырды.";
const NOW = new Date("2026-11-30T08:00:00Z");
const student = { studentId: "s1", classId: "c1" };

function setup() {
  const store = createMemoryStore({
    classes: [{ id: "c1", teacherId: "t1", code: "ALMA-5B", name: "5Б", studentCount: 2, sessionVersion: 1 }],
    students: [
      { id: "s1", classId: "c1", number: 1, secretHash: "x" },
      { id: "s2", classId: "c1", number: 2, secretHash: "x" },
    ],
  });
  let calls = 0;
  let fail = false;
  const llm: UkiLlm = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 5));
    if (fail) throw new Error("boom");
    return { text: "Жарайсың!", inputTokens: 1000, outputTokens: 200 };
  };
  const deps = { llm, tale: async (slug: string) => (slug === "kz-test" ? tale : null), now: NOW };
  const read = async (sid = "s1") => {
    await store.startReading(sid, "kz-test", new Date(0));
    await store.markRead(sid, "kz-test", new Date(0));
  };
  return { store, deps, read, calls: () => calls, setFail: (v: boolean) => (fail = v) };
}

describe("almatyDay", () => {
  it("uses the Almaty date (UTC+5)", () => {
    expect(almatyDay(new Date("2026-11-30T18:59:00Z"))).toBe("2026-11-30");
    expect(almatyDay(new Date("2026-11-30T19:00:00Z"))).toBe("2026-12-01");
  });
});

describe("askUki", () => {
  it("answers and counts down the child's tries", async () => {
    const t = setup();
    await t.read();
    const r = await askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT });
    expect(r).toEqual({ ok: true, text: "Жарайсың!", left: 4 });
    expect(await t.store.aiMonthTotals("2026-11-01")).toEqual({ calls: 1, input: 1000, output: 200 });
  });

  it("refuses a tale the child has not finished, without calling Claude", async () => {
    const t = setup();
    expect(await askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT })).toEqual({ ok: false, reason: "not-read" });
    expect(t.calls()).toBe(0);
  });

  it("refuses bad text and unknown tales", async () => {
    const t = setup();
    await t.read();
    expect(await askUki(t.store, t.deps, student, { slug: "kz-test", text: "қысқа" })).toEqual({ ok: false, reason: "bad" });
    expect(await askUki(t.store, t.deps, student, { slug: "nope", text: TEXT })).toEqual({ ok: false, reason: "bad" });
    expect(t.calls()).toBe(0);
  });

  it("the 6th ask of the day hits the limit; the next day is allowed", async () => {
    const t = setup();
    await t.read();
    for (let i = 0; i < 5; i++) expect((await askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT })).ok).toBe(true);
    expect(await askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT })).toEqual({ ok: false, reason: "limit" });
    const tomorrow = { ...t.deps, now: new Date(NOW.getTime() + 86_400_000) };
    expect((await askUki(t.store, tomorrow, student, { slug: "kz-test", text: TEXT })).ok).toBe(true);
  });

  it("parallel asks respect the limit", async () => {
    const t = setup();
    await t.read();
    const rs = await Promise.all(
      Array.from({ length: 8 }, () => askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT })),
    );
    expect(rs.filter((r) => r.ok)).toHaveLength(5);
    expect(t.calls()).toBe(5);
  });

  it("a failed Claude call does not use up a try", async () => {
    const t = setup();
    await t.read();
    t.setFail(true);
    expect(await askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT })).toEqual({ ok: false, reason: "failed" });
    t.setFail(false);
    expect(await askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT })).toEqual({ ok: true, text: "Жарайсың!", left: 4 });
  });

  it("the teacher's limits block: 0 per child, and the class limit", async () => {
    const t = setup();
    await t.read();
    await t.read("s2");
    await t.store.setClassAiLimits("c1", 0, 150);
    expect(await askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT })).toEqual({ ok: false, reason: "limit" });
    await t.store.setClassAiLimits("c1", 5, 1);
    expect((await askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT })).ok).toBe(true);
    expect(await askUki(t.store, t.deps, { studentId: "s2", classId: "c1" }, { slug: "kz-test", text: TEXT })).toEqual({
      ok: false, reason: "limit",
    });
  });

  it("the site limit and the monthly budget block", async () => {
    const t = setup();
    await t.read();
    await t.store.setAiSettings({ siteDailyLimit: 0, monthlyBudgetUsd: 5 });
    expect(await askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT })).toEqual({ ok: false, reason: "limit" });
    await t.store.setAiSettings({ siteDailyLimit: 500, monthlyBudgetUsd: 0.0001 });
    expect((await askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT })).ok).toBe(true);
    // 1000 in + 200 out = 0.0002 $ ≥ 0.0001 $ budget
    expect(await askUki(t.store, t.deps, student, { slug: "kz-test", text: TEXT })).toEqual({ ok: false, reason: "limit" });
  });

  it("has the exact Kazakh messages", () => {
    expect(UKI_MESSAGES.limit).toBe("Ақылды үкі демалып жатыр, ертең кел.");
    expect(UKI_MESSAGES.failed).toBe("Ақылды үкі қазір жауап бере алмады. Кейінірек қайталап көр.");
    expect(UKI_MESSAGES.bad).toBe("Ертегіні 2–3 сөйлеммен жаз (400 таңбаға дейін).");
    expect(UKI_MESSAGES["not-read"]).toBe("Алдымен ертегіні соңына дейін оқы.");
  });
});

describe("billed failures (refusal / cut answer) still count", () => {
  it("their tokens reach the month totals and they use up the child's tries", async () => {
    const { UkiBilledError } = await import("../../src/synyp/uki");
    const t = setup();
    await t.read();
    const billed = { ...t.deps, llm: (async () => { throw new UkiBilledError("max_tokens", 9000, 700); }) as UkiLlm };
    for (let i = 0; i < 5; i++) {
      expect(await askUki(t.store, billed, student, { slug: "kz-test", text: TEXT })).toEqual({ ok: false, reason: "failed" });
    }
    expect(await askUki(t.store, billed, student, { slug: "kz-test", text: TEXT })).toEqual({ ok: false, reason: "limit" });
    expect(await t.store.aiMonthTotals("2026-11-01")).toEqual({ calls: 0, input: 45_000, output: 3500 });
  });
});
