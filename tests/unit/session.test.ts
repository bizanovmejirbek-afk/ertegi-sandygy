import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  IDLE_MS, SESSION_COOKIE, getStudent, readSession, sessionSecret, signSession,
} from "@/synyp/session";
import { createMemoryStore } from "@/synyp/memory-store";
import { hashSecret } from "@/synyp/hash";
import { NOT_CONNECTED } from "@/lib/env";
import { resetStoreForTests } from "@/synyp/get-store";
import { kiruHandler, menHandler, shyguHandler, synypHandler } from "@/synyp/handlers";
import { RATE_MESSAGE } from "@/synyp/rate-limit";
import { GET as menGET } from "@/app/api/men/route";

const SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const T0 = Date.UTC(2026, 10, 29, 9, 0, 0);
const p = { sid: "s2", cid: "c1", v: 1, last: T0 };

describe("signSession / readSession", () => {
  it("round trip", () => {
    expect(readSession(signSession(p, SECRET), SECRET, T0)).toEqual(p);
  });

  it("tampered value is null", () => {
    const v = signSession(p, SECRET);
    const [body, sig] = v.split(".");
    const forged = Buffer.from(JSON.stringify({ ...p, sid: "s3" })).toString("base64url");
    expect(readSession(`${forged}.${sig}`, SECRET, T0)).toBeNull();
    expect(readSession(`${body}.${sig.slice(0, -2)}xx`, SECRET, T0)).toBeNull();
    expect(readSession(v, SECRET.replace("0", "1"), T0)).toBeNull();
    expect(readSession("garbage", SECRET, T0)).toBeNull();
    expect(readSession(undefined, SECRET, T0)).toBeNull();
  });

  it("30 min + 1 ms idle is null, 29 min is the payload", () => {
    const v = signSession(p, SECRET);
    expect(readSession(v, SECRET, T0 + IDLE_MS + 1)).toBeNull();
    expect(readSession(v, SECRET, T0 + 29 * 60_000)).toEqual(p);
  });
});

describe("sessionSecret", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("needs at least 32 characters", () => {
    vi.stubEnv("SESSION_SECRET", "short");
    expect(sessionSecret()).toBeNull();
    vi.stubEnv("SESSION_SECRET", SECRET);
    expect(sessionSecret()).toBe(SECRET);
  });
});

async function seeded() {
  return createMemoryStore({
    classes: [{ id: "c1", teacherId: "t1", code: "ALMA-5B", name: "5Б", studentCount: 3, sessionVersion: 1 }],
    students: [
      { id: "s1", classId: "c1", number: 1, secretHash: await hashSecret("аю-11") },
      { id: "s2", classId: "c1", number: 2, secretHash: await hashSecret("бота-47") },
      { id: "s3", classId: "c1", number: 3, secretHash: await hashSecret("тай-33") },
    ],
  });
}

describe("getStudent", () => {
  it("gives id, class and label for a valid cookie", async () => {
    const store = await seeded();
    expect(await getStudent(store, signSession(p, SECRET), SECRET, T0)).toEqual({
      studentId: "s2", classId: "c1", label: "5Б-02",
    });
  });

  it("is null after «Барлық құрылғылардан шығару» (sessionVersion bumped)", async () => {
    const store = await seeded();
    await store.bumpSessionVersion("c1");
    expect(await getStudent(store, signSession(p, SECRET), SECRET, T0)).toBeNull();
  });

  it("is null for a missing cookie, unknown student or a student of another class", async () => {
    const store = await seeded();
    expect(await getStudent(store, undefined, SECRET, T0)).toBeNull();
    expect(await getStudent(store, signSession({ ...p, sid: "nope" }, SECRET), SECRET, T0)).toBeNull();
    expect(await getStudent(store, signSession({ ...p, cid: "c9" }, SECRET), SECRET, T0)).toBeNull();
  });
});

const cookieOf = (res: Response) => {
  const raw = res.headers.get("set-cookie") ?? "";
  const m = raw.match(new RegExp(`${SESSION_COOKIE}=([^;]*)`));
  return { raw, value: m ? decodeURIComponent(m[1]) : null };
};

describe("handlers", () => {
  it("store null → 503 NOT_CONNECTED everywhere", async () => {
    const req = new NextRequest("http://x/api/kiru", { method: "POST", body: "{}" });
    for (const res of [
      await kiruHandler(null, SECRET, req, T0),
      await synypHandler(null, "ALMA-5B", req, T0),
      await shyguHandler(null, req),
      await menHandler(null, SECRET, undefined, T0),
      await menHandler(await seeded(), null, undefined, T0),
    ]) {
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ message: NOT_CONNECTED });
    }
  });

  it("kiru: ok sets an httpOnly cookie, wrong secret gives the message, bad body is 400", async () => {
    const store = await seeded();
    const post = (body: unknown) =>
      new NextRequest("http://x/api/kiru", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });

    const ok = await kiruHandler(store, SECRET, post({ code: " alma-5b ", number: 2, secret: "бота-47" }), T0);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true, label: "5Б-02" });
    const c = cookieOf(ok);
    expect(c.raw).toMatch(/HttpOnly/i);
    expect(c.raw).toMatch(/SameSite=lax/i);
    expect(c.raw).toMatch(/Path=\//);
    expect(c.raw).toMatch(/Max-Age=1800/);
    expect(readSession(c.value!, SECRET, T0)).toEqual({ sid: "s2", cid: "c1", v: 1, last: T0 });

    const wrong = await kiruHandler(store, SECRET, post({ code: "ALMA-5B", number: 2, secret: "аю-11" }), T0);
    expect(wrong.status).toBe(200);
    expect(await wrong.json()).toEqual({ ok: false, reason: "wrong", message: "Құпия сөз дұрыс емес." });
    expect(wrong.headers.get("set-cookie")).toBeNull();

    expect((await kiruHandler(store, SECRET, post("not json"), T0)).status).toBe(400);
    expect((await kiruHandler(store, SECRET, post({ code: "ALMA-5B", number: "2" }), T0)).status).toBe(400);
  });

  it("kiru: text/plain is 400, cross-origin is 403, the 121st login from one IP is 429", async () => {
    const store = await seeded();
    const body = JSON.stringify({ code: "ALMA-5B", number: 2, secret: "аю-11" });
    const mk = (h: Record<string, string>) =>
      new NextRequest("http://x/api/kiru", { method: "POST", headers: h, body });
    const json = { "content-type": "application/json" };

    expect((await kiruHandler(store, SECRET, mk({ "content-type": "text/plain" }), T0)).status).toBe(400);
    const evil = await kiruHandler(store, SECRET, mk({ ...json, origin: "https://evil.example", host: "x" }), T0);
    expect(evil.status).toBe(403);

    const ip = { ...json, "x-forwarded-for": " 9.9.9.9 , 10.0.0.1" };
    for (let i = 0; i < 120; i++) expect((await kiruHandler(store, SECRET, mk(ip), T0 + i)).status).toBe(200);
    const over = await kiruHandler(store, SECRET, mk(ip), T0 + 40);
    expect(over.status).toBe(429);
    expect(await over.json()).toEqual({ message: RATE_MESSAGE });
    // Another client is unaffected; the class lookup has its own, larger budget.
    expect((await kiruHandler(store, SECRET, mk({ ...json, "x-forwarded-for": "8.8.8.8" }), T0 + 40)).status).toBe(200);
    const syn = await synypHandler(store, "ALMA-5B", new Request("http://x/api/kiru/synyp", { headers: ip }), T0 + 40);
    expect(syn.status).toBe(200);
    for (let i = 0; i < 299; i++) await synypHandler(store, "ALMA-5B", new Request("http://x/api/kiru/synyp", { headers: ip }), T0 + 50);
    const synOver = await synypHandler(store, "ALMA-5B", new Request("http://x/api/kiru/synyp", { headers: ip }), T0 + 60);
    expect(synOver.status).toBe(429);
    expect(await synOver.json()).toEqual({ message: RATE_MESSAGE });
  });

  it("shygu: cross-origin is 403", async () => {
    const res = await shyguHandler(await seeded(), new Request("http://x/api/shygu", {
      method: "POST", headers: { origin: "https://evil.example", host: "x" },
    }));
    expect(res.status).toBe(403);
  });

  it("synyp: class name and count, or 404 with the no-class message", async () => {
    const store = await seeded();
    const ok = await synypHandler(store, "alma-5b", new Request("http://x/api/kiru/synyp"), T0);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ name: "5Б", studentCount: 3 });
    const no = await synypHandler(store, "NOPE-1", new Request("http://x/api/kiru/synyp"), T0);
    expect(no.status).toBe(404);
    expect(await no.json()).toEqual({ message: "Мұндай сынып коды жоқ." });
    expect((await synypHandler(store, null, new Request("http://x/api/kiru/synyp"), T0)).status).toBe(404);
  });

  it("men: 200 with label and a re-issued cookie (sliding window), else 401", async () => {
    const store = await seeded();
    const later = T0 + 20 * 60_000;
    const res = await menHandler(store, SECRET, signSession(p, SECRET), later);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ label: "5Б-02", points: 0, badges: [], lastTale: null, read: [], testDue: "pre" });
    expect(readSession(cookieOf(res).value!, SECRET, later)).toEqual({ ...p, last: later });

    const stale = await menHandler(store, SECRET, signSession(p, SECRET), T0 + IDLE_MS + 1);
    expect(stale.status).toBe(401);
    expect((await menHandler(store, SECRET, undefined, T0)).status).toBe(401);
  });

  it("shygu clears the cookie", async () => {
    const res = await shyguHandler(await seeded(), new Request("http://x/api/shygu", { method: "POST" }));
    expect(res.status).toBe(200);
    expect(cookieOf(res).raw).toMatch(new RegExp(`${SESSION_COOKIE}=;.*Max-Age=0`, "i"));
  });
});

describe("GET /api/men route", () => {
  const KEYS = ["SYNYP_STORE", "SYNYP_SEED", "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SECRET_KEY", "SESSION_SECRET", "ADMIN_EMAILS"];
  beforeEach(() => {
    for (const k of KEYS) vi.stubEnv(k, "");
    resetStoreForTests();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    resetStoreForTests();
  });

  it("with getStore() null → 503 with NOT_CONNECTED", async () => {
    const res = await menGET(new NextRequest("http://x/api/men"));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ message: NOT_CONNECTED });
  });
});
