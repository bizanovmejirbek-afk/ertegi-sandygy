import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { NOT_CONNECTED } from "@/lib/env";
import { sameOrigin } from "./origin";
import { RATE_MESSAGE, clientIp, limited } from "./rate-limit";
import { LOGIN_MESSAGES, classForLogin, studentLogin } from "./service";
import {
  SESSION_COOKIE, getStudent, readSession, sessionCookieOptions, signSession, type SessionStudent,
} from "./session";
import type { Store } from "./store";
import { testDue } from "./test-due";
import { TEST_VERSION } from "@/content/test-schema";

// Route logic for the student login API. The route files only read env, cookies and the clock.

const NO_STORE = { "Cache-Control": "no-store" };

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

export const notConnected = () => json({ message: NOT_CONNECTED }, 503);

// Generous per-IP caps (a whole class may share one school IP); the per-student lockout is the main guard.
const KIRU_MAX = 120;
const SYNYP_MAX = 300;
const WINDOW_MS = 10 * 60 * 1000;

const tooMany = async (store: Store, req: Request, now: number, prefix: string, max: number) =>
  (await limited(store, `${prefix}:${clientIp(req)}`, max, WINDOW_MS, now))
    ? json({ message: RATE_MESSAGE }, 429)
    : null;

export const forbidden = () => json({ message: "forbidden" }, 403);

const LoginBody = z.object({
  code: z.string().trim().min(1).max(40),
  number: z.number().int().min(1).max(99),
  secret: z.string().min(1).max(60),
});

/** POST /api/kiru {code, number, secret}. */
export async function kiruHandler(
  store: Store | null,
  secret: string | null,
  req: Request,
  now: number,
): Promise<NextResponse> {
  if (!store || !secret) return notConnected();
  if (!sameOrigin(req)) return forbidden();
  const over = await tooMany(store, req, now, "kiru", KIRU_MAX);
  if (over) return over;
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return json({ message: "bad-request" }, 400);
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return json({ message: "bad-request" }, 400);
  }
  const body = LoginBody.safeParse(raw);
  if (!body.success) return json({ message: "bad-request" }, 400);

  const r = await studentLogin(store, body.data.code, body.data.number, body.data.secret, new Date(now));
  if (!r.ok) return json({ ok: false, reason: r.reason, message: LOGIN_MESSAGES[r.reason] });

  const res = json({ ok: true, label: r.label });
  res.cookies.set(
    SESSION_COOKIE,
    signSession({ sid: r.studentId, cid: r.classId, v: r.sessionVersion, last: now }, secret),
    sessionCookieOptions(),
  );
  return res;
}

/** GET /api/kiru/synyp?code= → class name and number of students. */
export async function synypHandler(
  store: Store | null,
  code: string | null,
  req: Request,
  now: number,
): Promise<NextResponse> {
  if (!store) return notConnected();
  const over = await tooMany(store, req, now, "kiru-synyp", SYNYP_MAX);
  if (over) return over;
  const c = code && code.trim() ? await classForLogin(store, code.slice(0, 40)) : null;
  if (!c) return json({ message: LOGIN_MESSAGES["no-class"] }, 404);
  return json({ name: c.name, studentCount: c.studentCount });
}

function clearCookie(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}

/** POST /api/shygu: logout. */
export async function shyguHandler(store: Store | null, req: Request): Promise<NextResponse> {
  if (!store) return notConnected();
  if (!sameOrigin(req)) return forbidden();
  return clearCookie(json({ ok: true }));
}

/** The student of a request's session cookie (server time `now`), or null. */
export function requireStudent(
  store: Store,
  secret: string,
  req: Request,
  now: number,
): Promise<SessionStudent | null> {
  return getStudent(store, cookieOf(req, SESSION_COOKIE), secret, now);
}

/** One cookie's value from the Cookie header (works for Request and NextRequest). */
export function cookieOf(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return undefined;
}

/** GET /api/men: who is logged in. Re-issues the cookie with last = now (sliding idle window). */
export async function menHandler(
  store: Store | null,
  secret: string | null,
  cookieValue: string | undefined,
  now: number,
  testVersion: string = TEST_VERSION,
): Promise<NextResponse> {
  if (!store || !secret) return notConnected();
  const student = await getStudent(store, cookieValue, secret, now);
  if (!student) {
    const res = json({ message: "unauthorized" }, 401);
    return cookieValue ? clearCookie(res) : res;
  }
  const [points, badges, progress, due] = await Promise.all([
    store.pointsOf(student.studentId),
    store.badgesOf(student.studentId),
    store.progressOf(student.studentId),
    testDue(store, student.studentId, student.classId, testVersion),
  ]);
  // «Жалғастыру» on the home page: the latest started tale that is not finished yet.
  let last: { slug: string; at: number } | null = null;
  for (const p of progress) {
    if (p.readDone || !p.startedAt) continue;
    if (!last || p.startedAt.getTime() > last.at) last = { slug: p.taleSlug, at: p.startedAt.getTime() };
  }
  const res = json({
    label: student.label,
    points,
    badges: badges.map((b) => b.badgeId),
    lastTale: last ? { slug: last.slug } : null,
    read: progress.filter((p) => p.readDone).map((p) => p.taleSlug),
    // Same rule as /api/test: the header's «Тест» link, the login redirect and the game's lock.
    testDue: due,
  });
  // getStudent has verified this payload (signature, idle time, class version).
  const p = readSession(cookieValue, secret, now)!;
  res.cookies.set(SESSION_COOKIE, signSession({ ...p, last: now }, secret), sessionCookieOptions());
  return res;
}
