import { describe, expect, it } from "vitest";
import { createMemoryStore } from "@/synyp/memory-store";
import { SESSION_COOKIE, signSession } from "@/synyp/session";
import { createGame, type FactsSource, type TaleFacts } from "@/synyp/game";
import { reitingHandler, synypMenHandler, type GameDeps } from "@/synyp/game-handlers";
import * as reitingRoute from "@/app/api/reiting/route";
import * as menRoute from "@/app/api/synyp/men/route";

const SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const NOW = new Date("2026-11-29T10:00:00Z");
const DAY = 24 * 60 * 60_000;
const ago = (ms: number) => new Date(NOW.getTime() - ms);

const TALES: TaleFacts[] = [
  { slug: "a", people: "kz", readingMinutes: 5, hiddenIds: [], secretIds: new Map([["a-s1", "b"], ["a-s2", "gone"], ["a-s3", "b"]]), quiz: new Map() },
  { slug: "b", people: "uz", readingMinutes: 5, hiddenIds: [], secretIds: new Map(), quiz: new Map() },
];
const facts: FactsSource = {
  taleFacts: async (slug) => TALES.find((t) => t.slug === slug) ?? null,
  allTaleFacts: async () => TALES,
};
const deps: GameDeps = {
  game: createGame(facts),
  secret: SECRET,
  glossaryEntry: async () => null,
  glossaryAll: async () => ({}),
  facts,
  taleTitles: async () => ({ a: "Алғашқы", b: "Екінші" }),
  testVersion: "v1",
};

/** 12 students in 5Б; the caller picks who is logged in. */
function setup(me: number) {
  const store = createMemoryStore({
    classes: [{ id: "c1", teacherId: "t1", code: "ALMA-5B", name: "5Б", studentCount: 12, sessionVersion: 1 }],
    students: Array.from({ length: 12 }, (_, i) => ({ id: `s${i + 1}`, classId: "c1", number: i + 1, secretHash: "x" })),
  });
  const cookie = `${SESSION_COOKIE}=${signSession({ sid: `s${me}`, cid: "c1", v: 1, last: NOW.getTime() }, SECRET)}`;
  return { store, cookie };
}
const req = (path: string, cookie?: string) =>
  new Request(`http://x${path}`, { headers: cookie ? { cookie, host: "x" } : { host: "x" } });

describe("GET /api/reiting", () => {
  it("orders by points desc then label asc, includes 0-point students, top is 10", async () => {
    const { store, cookie } = setup(1);
    await store.addPoints("s5", "r", "1", 30);
    await store.addPoints("s3", "r", "1", 20);
    await store.addPoints("s2", "r", "1", 20);
    const res = await reitingHandler(store, req("/api/reiting?period=all", cookie), NOW, deps);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const b = await res.json();
    expect(b.top).toHaveLength(10);
    expect(b.top.slice(0, 4).map((e: { label: string }) => e.label)).toEqual(["5Б-05", "5Б-02", "5Б-03", "5Б-01"]);
    expect(b.top[3]).toEqual({ label: "5Б-01", points: 0, badges: [] });
    expect(b.me).toEqual({ label: "5Б-01", points: 0, place: 4 });
  });

  it("me is correct outside the top 10 and zero-point ties go by label", async () => {
    const { store, cookie } = setup(12);
    const res = await reitingHandler(store, req("/api/reiting", cookie), NOW, deps);
    const b = await res.json();
    expect(b.me).toEqual({ label: "5Б-12", points: 0, place: 12 });
    expect(b.top.map((e: { label: string }) => e.label)).not.toContain("5Б-12");
  });

  it("week counts only the last 7 days; all counts everything", async () => {
    const { store } = setup(2);
    await store.addPoints("s2", "r", "x", 5); // stamped with the real clock
    const pts = async (period: string, days: number) => {
      const now = new Date(Date.now() + days * DAY);
      const cookie = `${SESSION_COOKIE}=${signSession({ sid: "s2", cid: "c1", v: 1, last: now.getTime() }, SECRET)}`;
      return (await (await reitingHandler(store, req(`/api/reiting?period=${period}`, cookie), now, deps)).json()).me.points;
    };
    expect(await pts("week", 6)).toBe(5);
    expect(await pts("week", 8)).toBe(0);
    expect(await pts("all", 8)).toBe(5);
  });

  it("includes badges, rejects a bad period, 401 / 503", async () => {
    const { store, cookie } = setup(1);
    await store.addBadge("s1", "egizder");
    const b = await (await reitingHandler(store, req("/api/reiting", cookie), NOW, deps)).json();
    expect(b.top.find((e: { label: string }) => e.label === "5Б-01").badges).toEqual(["egizder"]);
    expect((await reitingHandler(store, req("/api/reiting?period=year", cookie), NOW, deps)).status).toBe(400);
    expect((await reitingHandler(store, req("/api/reiting"), NOW, deps)).status).toBe(401);
    expect((await reitingHandler(null, req("/api/reiting", cookie), NOW, deps)).status).toBe(503);
  });

  it("never mixes in another class: labels, points, places and badges stay in the session's class", async () => {
    const store = createMemoryStore({
      classes: [
        { id: "c1", teacherId: "t1", code: "ALMA-5B", name: "5Б", studentCount: 2, sessionVersion: 1 },
        { id: "c2", teacherId: "t1", code: "ALMA-6A", name: "6А", studentCount: 3, sessionVersion: 1 },
      ],
      students: [
        { id: "s1", classId: "c1", number: 1, secretHash: "x" },
        { id: "s2", classId: "c1", number: 2, secretHash: "x" },
        { id: "o1", classId: "c2", number: 1, secretHash: "x" },
        { id: "o2", classId: "c2", number: 2, secretHash: "x" },
        { id: "o3", classId: "c2", number: 3, secretHash: "x" },
      ],
    });
    await store.addPoints("s1", "r", "1", 5);
    await store.addPoints("o1", "r", "1", 500);
    await store.addPoints("o2", "r", "1", 400);
    await store.addBadge("o1", "zerek-koz");
    await store.addBadge("s1", "egizder");
    const cookie = `${SESSION_COOKIE}=${signSession({ sid: "s1", cid: "c1", v: 1, last: NOW.getTime() }, SECRET)}`;
    for (const period of ["all", "week"]) {
      const b = await (await reitingHandler(store, req(`/api/reiting?period=${period}`, cookie), NOW, deps)).json();
      expect(b.top.map((e: { label: string }) => e.label).sort()).toEqual(["5Б-01", "5Б-02"]);
      expect(JSON.stringify(b)).not.toContain("6А");
      expect(JSON.stringify(b)).not.toContain("zerek-koz");
      expect(b.me.place).toBe(1);
      expect(b.me.points).toBe(5);
    }
  });

  it("the route files export GET; with no store configured they answer 503", async () => {
    expect(typeof reitingRoute.GET).toBe("function");
    expect(typeof menRoute.GET).toBe("function");
    expect((await reitingRoute.GET(req("/api/reiting"))).status).toBe(503);
    expect((await menRoute.GET(req("/api/synyp/men"))).status).toBe(503);
  });
});

describe("GET /api/synyp/men", () => {
  it("returns badges and found secrets mapped to the target tale; unknown targets are skipped", async () => {
    const { store, cookie } = setup(1);
    await store.addBadge("s1", "zerek-koz");
    await store.addFind("s1", "secret", "a-s1", "a");
    await store.addFind("s1", "secret", "a-s2", "a");
    await store.addFind("s1", "secret", "a-s3", "a"); // a second secret pointing to the same tale
    await store.addFind("s1", "hidden", "h1", "a");
    const res = await synypMenHandler(store, req("/api/synyp/men", cookie), NOW, deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ badges: ["zerek-koz"], secrets: [{ toSlug: "b", title: "Екінші" }] });
  });

  it("401 / 503", async () => {
    const { store, cookie } = setup(1);
    expect((await synypMenHandler(store, req("/api/synyp/men"), NOW, deps)).status).toBe(401);
    expect((await synypMenHandler(null, req("/api/synyp/men", cookie), NOW, deps)).status).toBe(503);
  });
});
