import { describe, expect, it } from "vitest";
import type { Tale } from "../../src/content/schema";
import { createMemoryStore } from "../../src/synyp/memory-store";
import { SESSION_COOKIE, signSession } from "../../src/synyp/session";
import { ukiAskHandler, ukiStatusHandler, type UkiRouteDeps } from "../../src/synyp/uki-handlers";
import { UKI_MESSAGES, type UkiLlm } from "../../src/synyp/uki";

const SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const NOW = new Date("2026-11-30T08:00:00Z");
const TEXT = "Түлкі ләйлекті қонаққа шақырды.";
const tale = {
  slug: "kz-test", people: "kz", title: "Тест", readingMinutes: 1,
  paragraphs: [{ tokens: [{ t: "Бір бар екен.", w: false }] }], units: [], hidden: [], secrets: [], quiz: [], know: [],
} as unknown as Tale;

async function setup(o: { pre?: boolean; read?: boolean } = {}) {
  const store = createMemoryStore({
    classes: [{ id: "c1", teacherId: "t1", code: "ALMA-5B", name: "5Б", studentCount: 1, sessionVersion: 1 }],
    students: [{ id: "s1", classId: "c1", number: 1, secretHash: "x" }],
  });
  if (o.pre !== false) await store.saveTest("s1", "pre", "v1", [], 0, 12);
  if (o.read !== false) {
    await store.startReading("s1", "kz-test", new Date(0));
    await store.markRead("s1", "kz-test", new Date(0));
  }
  let calls = 0;
  const llm: UkiLlm = async () => {
    calls++;
    return { text: "Жарайсың!", inputTokens: 10, outputTokens: 5 };
  };
  const deps = (key: boolean = true): UkiRouteDeps => ({
    secret: SECRET, testVersion: "v1", llm: key ? llm : null,
    tale: async (slug) => (slug === "kz-test" ? tale : null),
  });
  const cookie = `${SESSION_COOKIE}=${signSession({ sid: "s1", cid: "c1", v: 1, last: NOW.getTime() }, SECRET)}`;
  return { store, deps, cookie, calls: () => calls };
}

const post = (body: unknown, o: { cookie?: string; origin?: string; ip?: string } = {}) =>
  new Request("http://x/api/uki", {
    method: "POST",
    headers: {
      host: "x", "content-type": "application/json", ...(o.cookie ? { cookie: o.cookie } : {}),
      ...(o.origin ? { origin: o.origin } : {}), "x-forwarded-for": o.ip ?? "1.2.3.4",
    },
    body: JSON.stringify(body),
  });
const get = (cookie?: string) => new Request("http://x/api/uki", { headers: { host: "x", ...(cookie ? { cookie } : {}) } });

describe("/api/uki", () => {
  it("without an API key: 503 and Claude is never called; status says disabled", async () => {
    const t = await setup();
    const r = await ukiAskHandler(t.store, post({ slug: "kz-test", text: TEXT }, { cookie: t.cookie }), NOW, t.deps(false));
    expect(r.status).toBe(503);
    expect(t.calls()).toBe(0);
    const s = await ukiStatusHandler(t.store, get(t.cookie), NOW, t.deps(false));
    expect(await s.json()).toEqual({ enabled: false, left: 0 });
  });

  it("answers a finished tale and reports the tries left", async () => {
    const t = await setup();
    const r = await ukiAskHandler(t.store, post({ slug: "kz-test", text: TEXT }, { cookie: t.cookie }), NOW, t.deps());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ text: "Жарайсың!", left: 4 });
    expect(r.headers.get("cache-control")).toContain("no-store");
    const s = await ukiStatusHandler(t.store, get(t.cookie), NOW, t.deps());
    expect(await s.json()).toEqual({ enabled: true, left: 4 });
  });

  it("limit → 429 with the owl's message", async () => {
    const t = await setup();
    await t.store.setClassAiLimits("c1", 0, 150);
    const r = await ukiAskHandler(t.store, post({ slug: "kz-test", text: TEXT }, { cookie: t.cookie }), NOW, t.deps());
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ message: UKI_MESSAGES.limit });
    expect(await (await ukiStatusHandler(t.store, get(t.cookie), NOW, t.deps())).json()).toEqual({ enabled: false, left: 0 });
  });

  it("pre-test due → 409, unread tale → 409, bad text → 400", async () => {
    const pre = await setup({ pre: false });
    expect((await ukiAskHandler(pre.store, post({ slug: "kz-test", text: TEXT }, { cookie: pre.cookie }), NOW, pre.deps())).status).toBe(409);
    const unread = await setup({ read: false });
    const r = await ukiAskHandler(unread.store, post({ slug: "kz-test", text: TEXT }, { cookie: unread.cookie }), NOW, unread.deps());
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ message: UKI_MESSAGES["not-read"] });
    const t = await setup();
    const b = await ukiAskHandler(t.store, post({ slug: "kz-test", text: "қысқа" }, { cookie: t.cookie }), NOW, t.deps());
    expect(b.status).toBe(400);
    expect(await b.json()).toEqual({ message: UKI_MESSAGES.bad });
    expect(t.calls() + pre.calls() + unread.calls()).toBe(0);
  });

  it("cross-origin → 403, no session → 401", async () => {
    const t = await setup();
    expect((await ukiAskHandler(t.store, post({ slug: "kz-test", text: TEXT }, { cookie: t.cookie, origin: "https://evil.example" }), NOW, t.deps())).status).toBe(403);
    expect((await ukiAskHandler(t.store, post({ slug: "kz-test", text: TEXT }), NOW, t.deps())).status).toBe(401);
  });

  it("a failed Claude call → 502 with the failed message", async () => {
    const t = await setup();
    const deps = { ...t.deps(), llm: (async () => { throw new Error("x"); }) as UkiLlm };
    const r = await ukiAskHandler(t.store, post({ slug: "kz-test", text: TEXT }, { cookie: t.cookie }), NOW, deps);
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ message: UKI_MESSAGES.failed });
  });
});

describe("/api/uki route file", () => {
  it("is dynamic and answers 503 when the class part is not configured", async () => {
    const route = await import("../../src/app/api/uki/route");
    expect(route.dynamic).toBe("force-dynamic");
    expect((await route.GET(new Request("http://x/api/uki", { headers: { host: "x" } }))).status).toBe(503);
  });
});

describe("/api/uki status when the tries are used up", () => {
  it("stays enabled with left 0, so the owl can say «ертең кел»", async () => {
    const t = await setup();
    for (let i = 0; i < 5; i++) await ukiAskHandler(t.store, post({ slug: "kz-test", text: TEXT }, { cookie: t.cookie }), NOW, t.deps());
    expect(await (await ukiStatusHandler(t.store, get(t.cookie), NOW, t.deps())).json()).toEqual({ enabled: true, left: 0 });
  });
  it("a whole class behind one school IP is not stopped by the per-IP cap (150 asks fit)", async () => {
    const t = await setup();
    await t.store.setClassAiLimits("c1", 5, 150);
    let rate = 0;
    for (let i = 0; i < 150; i++) {
      const r = await ukiAskHandler(t.store, post({ slug: "kz-test", text: "қысқа" }, { cookie: t.cookie }), NOW, t.deps());
      if (r.status === 429) rate++;
    }
    expect(rate).toBe(0);
  });
});
