import { describe, expect, it } from "vitest";
import { NOT_CONNECTED } from "@/lib/env";
import type { GlossaryEntry } from "@/content/schema";
import { createMemoryStore } from "@/synyp/memory-store";
import { SESSION_COOKIE, signSession } from "@/synyp/session";
import { createGame, type FactsSource, type TaleFacts } from "@/synyp/game";
import { menHandler } from "@/synyp/handlers";
import {
  LOGIN_FIRST, OPEN_FIRST, bastauHandler, bittiHandler, jauapHandler, oquHandler, sandyqAddHandler,
  sandyqListHandler, tabuHandler, tapsyrmaHandler, type GameDeps,
} from "@/synyp/game-handlers";
import * as oquRoute from "@/app/api/oqu/route";
import * as bastauRoute from "@/app/api/oqu/bastau/route";
import * as bittiRoute from "@/app/api/oqu/bitti/route";
import * as tabuRoute from "@/app/api/tabu/route";
import * as tapsyrmaRoute from "@/app/api/tapsyrma/route";
import * as sandyqRoute from "@/app/api/sandyq/route";
import * as jauapRoute from "@/app/api/sandyq/jauap/route";

const SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const T0 = new Date("2026-11-29T10:00:00Z");
const MIN = 60_000;
const at = (ms: number) => new Date(T0.getTime() + ms);

const TALES: TaleFacts[] = [
  {
    slug: "kz-tale",
    people: "kz",
    readingMinutes: 5,
    hiddenIds: ["h1", "h2"],
    secretIds: new Map([["s1", "uz-tale"]]),
    quiz: new Map([["q1", 2]]),
  },
  { slug: "uz-tale", people: "uz", readingMinutes: 5, hiddenIds: [], secretIds: new Map(), quiz: new Map() },
];
const facts: FactsSource = {
  async taleFacts(slug) {
    return TALES.find((t) => t.slug === slug) ?? null;
  },
  async allTaleFacts() {
    return TALES;
  },
};
const entry = (id: string, kk: string): GlossaryEntry => ({
  id, lemma: id.slice(3), people: "uz", kind: "word", kk, uz: "", tt: "", kg: "", meaningKk: "",
  cognate: false, key: false, verified: true,
});
const GLOSSARY: Record<string, GlossaryEntry> = {
  "uz:чол": entry("uz:чол", "шал"),
  "uz:бос": entry("uz:бос", ""),
  "uz:от": entry("uz:от", "ат"),
  "uz:сув": entry("uz:сув", "су"),
  "uz:тоғ": entry("uz:тоғ", "тау"),
  "uz:нон": entry("uz:нон", "нан"),
  "uz:ош": entry("uz:ош", " Ас "),
  "uz:бўш": entry("uz:бўш", "  "),
};
const deps = (secret: string | null = SECRET): GameDeps => ({
  game: createGame(facts),
  secret,
  glossaryEntry: async (id) => (Object.hasOwn(GLOSSARY, id) ? GLOSSARY[id] : null),
  glossaryAll: async () => GLOSSARY,
  facts,
  taleTitles: async () => ({}),
});

async function setup() {
  const store = createMemoryStore({
    classes: [{ id: "c1", teacherId: "t1", code: "ALMA-5B", name: "5Б", studentCount: 2, sessionVersion: 1 }],
    students: [
      { id: "s1", classId: "c1", number: 1, secretHash: "x" },
      { id: "s2", classId: "c1", number: 2, secretHash: "y" },
    ],
  });
  const cookie = `${SESSION_COOKIE}=${signSession({ sid: "s2", cid: "c1", v: 1, last: T0.getTime() }, SECRET)}`;
  return { store, cookie };
}

type Opts = { cookie?: string; origin?: string; type?: string; raw?: string };
function post(path: string, body: unknown, o: Opts = {}): Request {
  const headers: Record<string, string> = { host: "x", "content-type": o.type ?? "application/json" };
  if (o.cookie) headers.cookie = o.cookie;
  if (o.origin) headers.origin = o.origin;
  return new Request(`http://x${path}`, {
    method: "POST",
    headers,
    body: o.raw ?? JSON.stringify(body),
  });
}
function get(path: string, cookie?: string): Request {
  return new Request(`http://x${path}`, { headers: cookie ? { cookie, host: "x" } : { host: "x" } });
}

type PostHandler = typeof tabuHandler;
const POSTS: [string, PostHandler, string, unknown][] = [
  ["bastau", bastauHandler, "/api/oqu/bastau", { slug: "kz-tale" }],
  ["bitti", bittiHandler, "/api/oqu/bitti", { slug: "kz-tale" }],
  ["tabu", tabuHandler, "/api/tabu", { slug: "kz-tale", kind: "hidden", id: "h1" }],
  ["tapsyrma", tapsyrmaHandler, "/api/tapsyrma", { slug: "kz-tale", id: "q1", choice: 2 }],
  ["sandyq add", sandyqAddHandler, "/api/sandyq", { lemmaId: "uz:чол" }],
  ["jauap", jauapHandler, "/api/sandyq/jauap", { lemmaId: "uz:чол", choice: "шал" }],
];
const GETS: [string, typeof oquHandler, string][] = [
  ["oqu", oquHandler, "/api/oqu?slug=kz-tale"],
  ["sandyq list", sandyqListHandler, "/api/sandyq"],
];

describe("game routes: shared guards", () => {
  it.each(POSTS)("%s: 503 / 403 / 400 / 401, no-store", async (_n, h, path, body) => {
    const { store, cookie } = await setup();
    const no = await h(null, post(path, body, { cookie }), T0, deps());
    expect(no.status).toBe(503);
    expect(await no.json()).toEqual({ message: NOT_CONNECTED });
    expect((await h(store, post(path, body, { cookie }), T0, deps(null))).status).toBe(503);

    const evil = await h(store, post(path, body, { cookie, origin: "https://evil.example" }), T0, deps());
    expect(evil.status).toBe(403);
    expect((await h(store, post(path, body, { cookie, type: "text/plain" }), T0, deps())).status).toBe(400);
    expect((await h(store, post(path, body, { cookie, raw: "not json" }), T0, deps())).status).toBe(400);
    expect((await h(store, post(path, { nope: 1 }, { cookie }), T0, deps())).status).toBe(400);

    const anon = await h(store, post(path, body), T0, deps());
    expect(anon.status).toBe(401);
    expect(await anon.json()).toEqual({ message: LOGIN_FIRST });
    expect(anon.headers.get("cache-control")).toBe("no-store");
    // idle cookie (server time) is not a session
    expect((await h(store, post(path, body, { cookie }), at(31 * MIN), deps())).status).toBe(401);
  });

  it.each(GETS)("%s: 503 / 401, no-store", async (_n, h, path) => {
    const { store, cookie } = await setup();
    expect((await h(null, get(path, cookie), T0, deps())).status).toBe(503);
    const anon = await h(store, get(path), T0, deps());
    expect(anon.status).toBe(401);
    expect(await anon.json()).toEqual({ message: LOGIN_FIRST });
    const ok = await h(store, get(path, cookie), T0, deps());
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
  });
});

describe("reading", () => {
  it("bastau then bitti after 40% of reading time awards +10 once", async () => {
    const { store, cookie } = await setup();
    const d = deps();
    const s = await bastauHandler(store, post("/api/oqu/bastau", { slug: "kz-tale" }, { cookie }), T0, d);
    expect(await s.json()).toEqual({ ok: true });

    const early = await bittiHandler(store, post("/api/oqu/bitti", { slug: "kz-tale" }, { cookie }), at(MIN), d);
    expect(await early.json()).toEqual({ points: 0, total: 0, badges: [], message: "Ертегіні соңына дейін оқы." });

    const ok = await bittiHandler(store, post("/api/oqu/bitti", { slug: "kz-tale" }, { cookie }), at(2 * MIN), d);
    expect(await ok.json()).toEqual({ points: 10, total: 10, badges: [] });
    const again = await bittiHandler(store, post("/api/oqu/bitti", { slug: "kz-tale" }, { cookie }), at(3 * MIN), d);
    expect((await again.json()).points).toBe(0);
  });

  it("a time in the body is ignored (server time only)", async () => {
    const { store, cookie } = await setup();
    const d = deps();
    await bastauHandler(store, post("/api/oqu/bastau", { slug: "kz-tale", now: 0 }, { cookie }), T0, d);
    const r = await bittiHandler(
      store, post("/api/oqu/bitti", { slug: "kz-tale", now: at(60 * MIN).getTime() }, { cookie }), at(MIN), d,
    );
    expect((await r.json()).points).toBe(0);
  });

  it("bad slug is 400", async () => {
    const { store, cookie } = await setup();
    const r = await bastauHandler(store, post("/api/oqu/bastau", { slug: "../x" }, { cookie }), T0, deps());
    expect(r.status).toBe(400);
    expect((await oquHandler(store, get("/api/oqu?slug=", cookie), T0, deps())).status).toBe(400);
    expect((await oquHandler(store, get("/api/oqu", cookie), T0, deps())).status).toBe(400);
  });
});

describe("tabu and tapsyrma", () => {
  it("409 before the tale is opened, no award", async () => {
    const { store, cookie } = await setup();
    const d = deps();
    const t = await tabuHandler(store, post("/api/tabu", { slug: "kz-tale", kind: "hidden", id: "h1" }, { cookie }), T0, d);
    expect(t.status).toBe(409);
    expect(await t.json()).toEqual({ message: OPEN_FIRST });
    const q = await tapsyrmaHandler(store, post("/api/tapsyrma", { slug: "kz-tale", id: "q1", choice: 2 }, { cookie }), T0, d);
    expect(q.status).toBe(409);
    expect(await q.json()).toEqual({ message: "Алдымен ертегіні аш." });
    expect(await store.pointsOf("s2")).toBe(0);
    expect(await store.quizAnswersOf("s2")).toEqual([]);
  });

  it("hidden +5, secret +5 with opened, quiz +3 on first correct answer", async () => {
    const { store, cookie } = await setup();
    const d = deps();
    await bastauHandler(store, post("/api/oqu/bastau", { slug: "kz-tale" }, { cookie }), T0, d);

    const h = await tabuHandler(store, post("/api/tabu", { slug: "kz-tale", kind: "hidden", id: "h1" }, { cookie }), T0, d);
    expect(await h.json()).toEqual({ points: 5, total: 5, badges: [] });
    const h2 = await tabuHandler(store, post("/api/tabu", { slug: "kz-tale", kind: "hidden", id: "h2" }, { cookie }), T0, d);
    expect(await h2.json()).toEqual({ points: 5, total: 10, badges: ["zerek-koz"] });
    const sec = await tabuHandler(store, post("/api/tabu", { slug: "kz-tale", kind: "secret", id: "s1" }, { cookie }), T0, d);
    expect(await sec.json()).toEqual({ points: 5, total: 15, badges: [], opened: "uz-tale" });

    const q = await tapsyrmaHandler(store, post("/api/tapsyrma", { slug: "kz-tale", id: "q1", choice: 2 }, { cookie }), T0, d);
    expect(await q.json()).toEqual({ correct: true, rightIndex: 2, points: 3, total: 18, badges: [] });

    expect(
      (await tabuHandler(store, post("/api/tabu", { slug: "kz-tale", kind: "box", id: "h1" }, { cookie }), T0, d)).status,
    ).toBe(400);
    expect(
      (await tapsyrmaHandler(store, post("/api/tapsyrma", { slug: "kz-tale", id: "q1", choice: "2" }, { cookie }), T0, d)).status,
    ).toBe(400);
  });

  it("GET /api/oqu reports this tale's state and the whole chest", async () => {
    const { store, cookie } = await setup();
    const d = deps();
    const empty = await oquHandler(store, get("/api/oqu?slug=kz-tale", cookie), T0, d);
    expect(await empty.json()).toEqual({ started: false, readDone: false, finds: [], quiz: [], chest: [] });

    await bastauHandler(store, post("/api/oqu/bastau", { slug: "kz-tale" }, { cookie }), T0, d);
    await tabuHandler(store, post("/api/tabu", { slug: "kz-tale", kind: "hidden", id: "h1" }, { cookie }), T0, d);
    await tabuHandler(store, post("/api/tabu", { slug: "kz-tale", kind: "secret", id: "s1" }, { cookie }), T0, d);
    await tapsyrmaHandler(store, post("/api/tapsyrma", { slug: "kz-tale", id: "q1", choice: 0 }, { cookie }), T0, d);
    await sandyqAddHandler(store, post("/api/sandyq", { lemmaId: "uz:чол" }, { cookie }), T0, d);
    await bittiHandler(store, post("/api/oqu/bitti", { slug: "kz-tale" }, { cookie }), at(3 * MIN), d);
    await store.startReading("s2", "uz-tale", T0);
    await store.addFind("s2", "hidden", "x9", "uz-tale");

    const r = await oquHandler(store, get("/api/oqu?slug=kz-tale", cookie), T0, d);
    const body = await r.json();
    expect({ ...body, finds: [...body.finds].sort() }).toEqual({
      started: true,
      readDone: true,
      finds: ["h1", "s1"],
      quiz: [{ id: "q1", firstCorrect: false }],
      chest: ["uz:чол"],
    });
  });
});

describe("word chest", () => {
  it("add, list, answer +2 once; rightKk comes from the glossary", async () => {
    const { store, cookie } = await setup();
    const d = deps();
    const add = await sandyqAddHandler(store, post("/api/sandyq", { lemmaId: "uz:чол" }, { cookie }), T0, d);
    expect(await add.json()).toEqual({ points: 0, total: 0, badges: [] });

    const list = await sandyqListHandler(store, get("/api/sandyq", cookie), T0, d);
    expect(await list.json()).toMatchObject({ words: [{ lemmaId: "uz:чол", learned: false }] });

    const wrong = await jauapHandler(store, post("/api/sandyq/jauap", { lemmaId: "uz:чол", choice: "кемпір" }, { cookie }), T0, d);
    expect(await wrong.json()).toEqual({ correct: false, rightKk: "шал", points: 0, total: 0, badges: [] });
    const right = await jauapHandler(store, post("/api/sandyq/jauap", { lemmaId: "uz:чол", choice: " Шал " }, { cookie }), T0, d);
    expect(await right.json()).toEqual({ correct: true, rightKk: "шал", points: 2, total: 2, badges: [] });
    const again = await jauapHandler(store, post("/api/sandyq/jauap", { lemmaId: "uz:чол", choice: "шал" }, { cookie }), T0, d);
    expect((await again.json()).points).toBe(0);

    const after = await sandyqListHandler(store, get("/api/sandyq", cookie), T0, d);
    expect(await after.json()).toMatchObject({ words: [{ lemmaId: "uz:чол", learned: true }] });
  });

  type ListWord = { lemmaId: string; lemma: string; kk: string; people: string; learned: boolean; options: string[] };
  const listOf = async (store: Parameters<typeof sandyqListHandler>[0], cookie: string) =>
    ((await (await sandyqListHandler(store, get("/api/sandyq", cookie), T0, deps())).json()) as { words: ListWord[] }).words;

  it("list carries lemma, kk, people and 4 distinct options with the right kk", async () => {
    const { store, cookie } = await setup();
    await store.addWord("s2", "uz:чол");
    const [w] = await listOf(store, cookie);
    expect(w).toMatchObject({ lemmaId: "uz:чол", lemma: "чол", kk: "шал", people: "uz", learned: false });
    expect(w.options).toHaveLength(4);
    expect(new Set(w.options).size).toBe(4);
    expect(w.options).toContain("шал");
    // A one-word chest fills from the glossary: only non-empty, trimmed kk values.
    for (const o of w.options) expect(["шал", "ат", "су", "тау", "нан", "Ас"]).toContain(o);
  });

  it("options prefer other words of the chest", async () => {
    const { store, cookie } = await setup();
    for (const id of ["uz:чол", "uz:от", "uz:сув", "uz:тоғ"]) await store.addWord("s2", id);
    for (let i = 0; i < 5; i++) {
      for (const w of await listOf(store, cookie)) {
        expect([...w.options].sort()).toEqual(["ат", "су", "тау", "шал"].sort());
      }
    }
  });

  it("options are shuffled on the server", async () => {
    const { store, cookie } = await setup();
    await store.addWord("s2", "uz:чол");
    const firsts = new Set<number>();
    for (let i = 0; i < 40; i++) firsts.add((await listOf(store, cookie))[0].options.indexOf("шал"));
    expect(firsts.size).toBeGreaterThan(1);
  });

  it("words without a glossary entry or with an empty kk are skipped", async () => {
    const { store, cookie } = await setup();
    for (const id of ["uz:жоқ", "uz:бос", "uz:бўш", "uz:ош"]) await store.addWord("s2", id);
    const words = await listOf(store, cookie);
    expect(words.map((w) => w.lemmaId)).toEqual(["uz:ош"]);
    expect(words[0].kk).toBe("Ас");
    expect(words[0].options).toContain("Ас");
  });

  it("no award when the word is not in the chest", async () => {
    const { store, cookie } = await setup();
    const r = await jauapHandler(store, post("/api/sandyq/jauap", { lemmaId: "uz:чол", choice: "шал" }, { cookie }), T0, deps());
    expect(await r.json()).toEqual({ correct: true, rightKk: "шал", points: 0, total: 0, badges: [] });
  });

  it("unknown lemma, prototype keys and empty kk are 400; a client rightKk is ignored", async () => {
    const { store, cookie } = await setup();
    const d = deps();
    for (const lemmaId of ["uz:жоқ", "__proto__", "constructor"]) {
      expect((await sandyqAddHandler(store, post("/api/sandyq", { lemmaId }, { cookie }), T0, d)).status).toBe(400);
      expect(
        (await jauapHandler(store, post("/api/sandyq/jauap", { lemmaId, choice: "x" }, { cookie }), T0, d)).status,
      ).toBe(400);
    }
    expect(await store.wordsOf("s2")).toEqual([]);
    await store.addWord("s2", "uz:бос");
    expect(
      (await jauapHandler(store, post("/api/sandyq/jauap", { lemmaId: "uz:бос", choice: "" }, { cookie }), T0, d)).status,
    ).toBe(400);

    await sandyqAddHandler(store, post("/api/sandyq", { lemmaId: "uz:чол" }, { cookie }), T0, d);
    const forged = await jauapHandler(
      store, post("/api/sandyq/jauap", { lemmaId: "uz:чол", choice: "x", rightKk: "x" }, { cookie }), T0, d,
    );
    expect(await forged.json()).toMatchObject({ correct: false, rightKk: "шал", points: 0 });
  });
});

describe("/api/men", () => {
  it("keeps label and adds points and badge ids", async () => {
    const { store, cookie } = await setup();
    await store.addPoints("s2", "hidden", "h1", 5);
    await store.addBadge("s2", "zerek-koz");
    const value = cookie.slice(SESSION_COOKIE.length + 1);
    const r = await menHandler(store, SECRET, value, T0.getTime());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ label: "5Б-02", points: 5, badges: ["zerek-koz"], lastTale: null, read: [] });
  });

  it("adds the last started unfinished tale and the read tales", async () => {
    const { store, cookie } = await setup();
    await store.startReading("s2", "kz-tale", T0);
    await store.startReading("s2", "uz-tale", at(MIN));
    await store.startReading("s2", "tt-tale", at(2 * MIN));
    await store.markRead("s2", "tt-tale", at(3 * MIN));
    await store.markRead("s2", "kg-tale", at(3 * MIN));
    const value = cookie.slice(SESSION_COOKIE.length + 1);
    const body = await (await menHandler(store, SECRET, value, T0.getTime())).json();
    expect(body.lastTale).toEqual({ slug: "uz-tale" });
    expect([...body.read].sort()).toEqual(["kg-tale", "tt-tale"]);
  });
});

describe("route files", () => {
  const mods = [oquRoute, bastauRoute, bittiRoute, tabuRoute, tapsyrmaRoute, sandyqRoute, jauapRoute];
  it("are force-dynamic", () => {
    for (const m of mods) expect(m.dynamic).toBe("force-dynamic");
  });
  it("answer 503 when the class section is not configured", async () => {
    const res = [
      await oquRoute.GET(get("/api/oqu?slug=kz-tale")),
      await sandyqRoute.GET(get("/api/sandyq")),
      await bastauRoute.POST(post("/api/oqu/bastau", { slug: "kz-tale" })),
      await bittiRoute.POST(post("/api/oqu/bitti", { slug: "kz-tale" })),
      await tabuRoute.POST(post("/api/tabu", { slug: "kz-tale", kind: "hidden", id: "h1" })),
      await tapsyrmaRoute.POST(post("/api/tapsyrma", { slug: "kz-tale", id: "q1", choice: 1 })),
      await sandyqRoute.POST(post("/api/sandyq", { lemmaId: "uz:чол" })),
      await jauapRoute.POST(post("/api/sandyq/jauap", { lemmaId: "uz:чол", choice: "шал" })),
    ];
    for (const r of res) expect(r.status).toBe(503);
  });
});
