import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { NOT_CONNECTED } from "@/lib/env";
import type { TestFile } from "@/content/test-schema";
import { createMemoryStore } from "@/synyp/memory-store";
import { SESSION_COOKIE, signSession } from "@/synyp/session";
import { LOGIN_FIRST } from "@/synyp/game-handlers";
import { ALREADY_TAKEN, NOTHING_DUE, testGetHandler, testPostHandler, type TestDeps } from "@/synyp/test-handlers";
import * as testRoute from "@/app/api/test/route";

const SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const T0 = new Date("2026-11-29T10:00:00Z");
const MIN = 60_000;
const at = (ms: number) => new Date(T0.getTime() + ms);

// A fixture test (never the real v1.json): 3 questions, the right option is at 0, 1 and 2.
const TEST: TestFile = {
  version: "v1",
  questions: [
    { id: "q1", text: "Өзбекше *сув* қазақша қалай?", options: ["су", "ат", "тау", "нан"], answer: 0 },
    { id: "q2", text: "Қазақша *ат* татарша қалай?", options: ["су", "ат", "тау", "ипи"], answer: 1 },
    { id: "q3", text: "Қырғызша *тоо* қазақша қалай?", options: ["су", "ат", "тау", "нан"], answer: 2 },
  ],
};
const deps = (secret: string | null = SECRET): TestDeps => ({ secret, test: TEST });

async function setup() {
  const store = createMemoryStore({
    classes: [{ id: "c1", teacherId: "t1", code: "ALMA-5B", name: "5Б", studentCount: 2, sessionVersion: 1 }],
    students: [
      { id: "s1", classId: "c1", number: 1, secretHash: "x" },
      { id: "s2", classId: "c1", number: 2, secretHash: "y" },
    ],
  });
  const cookieOf = (sid: string, last = T0.getTime()) =>
    `${SESSION_COOKIE}=${signSession({ sid, cid: "c1", v: 1, last }, SECRET)}`;
  return { store, cookie: cookieOf("s2"), cookieOf };
}

type Opts = { cookie?: string; origin?: string; type?: string; raw?: string };
function post(body: unknown, o: Opts = {}): Request {
  const headers: Record<string, string> = { host: "x", "content-type": o.type ?? "application/json" };
  if (o.cookie) headers.cookie = o.cookie;
  if (o.origin) headers.origin = o.origin;
  return new Request("http://x/api/test", { method: "POST", headers, body: o.raw ?? JSON.stringify(body) });
}
const get = (cookie?: string) =>
  new Request("http://x/api/test", { headers: cookie ? { cookie, host: "x" } : { host: "x" } });

type Shown = { id: string; text: string; options: string[] };
type Got = { due: "pre" | "post" | null; version: string; questions?: Shown[]; token?: string };
async function open(store: ReturnType<typeof createMemoryStore>, cookie: string, now = T0): Promise<Got> {
  const r = await testGetHandler(store, get(cookie), now, deps());
  expect(r.status).toBe(200);
  expect(r.headers.get("cache-control")).toBe("no-store");
  return (await r.json()) as Got;
}

/** The displayed index of the right option of every displayed question (read from the file by text). */
function rightChoices(g: Got): number[] {
  return g.questions!.map((q) => {
    const orig = TEST.questions.find((t) => t.id === q.id)!;
    return q.options.indexOf(orig.options[orig.answer]);
  });
}

const decode = (token: string) => JSON.parse(Buffer.from(token.split(".")[0], "base64url").toString("utf8"));
const resign = (payload: unknown) => {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${createHmac("sha256", SECRET).update(`test:${body}`).digest("base64url")}`;
};

describe("GET /api/test", () => {
  it("503 without store or secret; 401 logged out", async () => {
    const { store, cookie } = await setup();
    const no = await testGetHandler(null, get(cookie), T0, deps());
    expect(no.status).toBe(503);
    expect(await no.json()).toEqual({ message: NOT_CONNECTED });
    expect((await testGetHandler(store, get(cookie), T0, deps(null))).status).toBe(503);
    const anon = await testGetHandler(store, get(), T0, deps());
    expect(anon.status).toBe(401);
    expect(await anon.json()).toEqual({ message: LOGIN_FIRST });
  });

  it("pre is due first: every question once, options shuffled but the same set, no answer index", async () => {
    const { store, cookie } = await setup();
    const g = await open(store, cookie);
    expect(g.due).toBe("pre");
    expect(g.version).toBe("v1");
    expect(typeof g.token).toBe("string");
    expect(g.questions!.map((q) => q.id).sort()).toEqual(["q1", "q2", "q3"]);
    for (const q of g.questions!) {
      expect(Object.keys(q).sort()).toEqual(["id", "options", "text"]);
      const orig = TEST.questions.find((t) => t.id === q.id)!;
      expect(q.text).toBe(orig.text);
      expect([...q.options].sort()).toEqual([...orig.options].sort());
    }
    expect(JSON.stringify(g)).not.toContain("answer");
  });

  it("the order changes between requests (question order or option order)", async () => {
    const { store, cookie } = await setup();
    const seen = new Set<string>();
    for (let i = 0; i < 20; i++) {
      const g = await open(store, cookie);
      seen.add(JSON.stringify(g.questions));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it("after pre: nothing due until the teacher opens the post-test; after post: nothing", async () => {
    const { store, cookie } = await setup();
    await store.saveTest("s2", "pre", "v1", [0, 1, 2], 3, 3);
    expect(await open(store, cookie)).toEqual({ due: null, version: "v1" });
    await store.setPostTestOpen("c1", true);
    expect((await open(store, cookie)).due).toBe("post");
    await store.saveTest("s2", "post", "v1", [0, 1, 2], 3, 3);
    expect(await open(store, cookie)).toEqual({ due: null, version: "v1" });
  });

  it("a pre result of another version does not count", async () => {
    const { store, cookie } = await setup();
    await store.saveTest("s2", "pre", "v0", [0], 1, 1);
    expect((await open(store, cookie)).due).toBe("pre");
  });

  it("an open post-test is not due before the pre-test", async () => {
    const { store, cookie } = await setup();
    await store.setPostTestOpen("c1", true);
    expect((await open(store, cookie)).due).toBe("pre");
  });
});

describe("POST /api/test", () => {
  it("guards: 503 / 403 / 400 / 401", async () => {
    const { store, cookie } = await setup();
    const body = { kind: "pre", token: "x.y", choices: [0, 0, 0] };
    expect((await testPostHandler(null, post(body, { cookie }), T0, deps())).status).toBe(503);
    expect((await testPostHandler(store, post(body, { cookie, origin: "https://evil.example" }), T0, deps())).status).toBe(403);
    expect((await testPostHandler(store, post(body, { cookie, type: "text/plain" }), T0, deps())).status).toBe(400);
    expect((await testPostHandler(store, post(body, { cookie, raw: "{" }), T0, deps())).status).toBe(400);
    expect((await testPostHandler(store, post({ kind: "mid", token: "x", choices: [] }, { cookie }), T0, deps())).status).toBe(400);
    const anon = await testPostHandler(store, post(body), T0, deps());
    expect(anon.status).toBe(401);
    expect(await anon.json()).toEqual({ message: LOGIN_FIRST });
  });

  it("scores through the signed shuffle and stores original indices in file order; no score to the child", async () => {
    const { store, cookie } = await setup();
    const g = await open(store, cookie);
    const right = rightChoices(g);
    // Right on q1 and q3; on q2 pick the displayed option that is originally «тау» (index 2).
    const choices = g.questions!.map((q, i) => (q.id === "q2" ? q.options.indexOf("тау") : right[i]));
    const r = await testPostHandler(store, post({ kind: "pre", token: g.token, choices }, { cookie }), at(5 * MIN), deps());
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.json()).toEqual({ ok: true });
    const [row] = await store.testsOf("s2");
    expect(row).toMatchObject({ kind: "pre", testVersion: "v1", answers: [0, 2, 2], score: 2, total: 3 });
    expect(await store.pointsOf("s2")).toBe(0);
  });

  it("second submit is 409 «Сен бұл тестті тапсырдың.» and keeps the first result", async () => {
    const { store, cookie } = await setup();
    const g = await open(store, cookie);
    const ok = await testPostHandler(store, post({ kind: "pre", token: g.token, choices: rightChoices(g) }, { cookie }), T0, deps());
    expect(ok.status).toBe(200);
    const again = await testPostHandler(store, post({ kind: "pre", token: g.token, choices: [0, 0, 0] }, { cookie }), T0, deps());
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ message: ALREADY_TAKEN });
    expect(ALREADY_TAKEN).toBe("Сен бұл тестті тапсырдың.");
    expect((await store.testsOf("s2"))[0].score).toBe(3);
  });

  it("tampered, foreign, stale or mismatched tokens are 400 and nothing is saved", async () => {
    const { store, cookie, cookieOf } = await setup();
    const g = await open(store, cookie);
    const token = g.token!;
    const choices = rightChoices(g);
    const p = decode(token);
    const send = (t: string, o: { kind?: string; c?: string; now?: Date; ch?: unknown } = {}) =>
      testPostHandler(
        store,
        post({ kind: o.kind ?? "pre", token: t, choices: o.ch ?? choices }, { cookie: o.c ?? cookie }),
        o.now ?? T0,
        deps(),
      );
    // payload changed without a new signature
    const swapped = { ...p, opts: p.opts.map(() => [0, 1, 2, 3]) };
    const forged = `${Buffer.from(JSON.stringify(swapped)).toString("base64url")}.${token.split(".")[1]}`;
    expect((await send(forged)).status).toBe(400);
    expect((await send(`${token}x`)).status).toBe(400);
    expect((await send("garbage")).status).toBe(400);
    // signed with another secret
    const other = `${token.split(".")[0]}.${createHmac("sha256", "z".repeat(40)).update(`test:${token.split(".")[0]}`).digest("base64url")}`;
    expect((await send(other)).status).toBe(400);
    // another child's token
    expect((await send(token, { c: cookieOf("s1") })).status).toBe(400);
    // kind or version mismatch
    expect((await send(token, { kind: "post" })).status).toBe(400);
    expect((await send(resign({ ...p, version: "v0" }))).status).toBe(400);
    // older than 2 hours (cookie kept fresh)
    const late = at(2 * 60 * MIN + 1);
    expect((await send(token, { now: late, c: cookieOf("s2", late.getTime()) })).status).toBe(400);
    // a correctly signed token with an order that is not the test
    expect((await send(resign({ ...p, order: ["q1", "q1", "q2"] }))).status).toBe(400);
    expect((await send(resign({ ...p, opts: p.opts.map(() => [0, 0, 1, 2]) }))).status).toBe(400);
    // wrong number of choices, out of range
    expect((await send(token, { ch: [0, 1] })).status).toBe(400);
    expect((await send(token, { ch: [0, 1, 4] })).status).toBe(400);
    expect((await send(token, { ch: [0, 1, -1] })).status).toBe(400);
    expect((await send(token, { ch: [0, 1, 1.5] })).status).toBe(400);
    expect(await store.testsOf("s2")).toEqual([]);
    // the real token still works
    expect((await send(token)).status).toBe(200);
  });

  it("post: only when due (pre done and the class post-test open)", async () => {
    const { store, cookie } = await setup();
    await store.saveTest("s2", "pre", "v1", [0, 1, 2], 3, 3);
    await store.setPostTestOpen("c1", true);
    const g = await open(store, cookie);
    expect(g.due).toBe("post");
    await store.setPostTestOpen("c1", false);
    const closed = await testPostHandler(store, post({ kind: "post", token: g.token, choices: rightChoices(g) }, { cookie }), T0, deps());
    expect(closed.status).toBe(409);
    expect(await closed.json()).toEqual({ message: NOTHING_DUE });
    await store.setPostTestOpen("c1", true);
    const ok = await testPostHandler(store, post({ kind: "post", token: g.token, choices: rightChoices(g) }, { cookie }), T0, deps());
    expect(ok.status).toBe(200);
    expect((await store.testsOf("s2")).map((t) => t.kind)).toEqual(["post", "pre"]);
  });

  it("the route answers 503 when the class section is not configured", async () => {
    expect((await testRoute.GET(get())).status).toBe(503);
    expect((await testRoute.POST(post({ kind: "pre", token: "x", choices: [] }))).status).toBe(503);
  });
});
