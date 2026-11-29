import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { studentLabel } from "./codes";
import type { Store } from "./store";

// Student session: a signed, httpOnly cookie. No name is ever in it — only ids and the class version.

export const SESSION_COOKIE = "es_student";
/** A session ends after 30 minutes without activity. */
export const IDLE_MS = 30 * 60_000;

export type SessionPayload = { sid: string; cid: string; v: number; last: number };

/** SESSION_SECRET (at least 32 characters), or null when it is not set. */
export function sessionSecret(): string | null {
  const s = process.env.SESSION_SECRET;
  return s && s.length >= 32 ? s : null;
}

const mac = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest();

export function signSession(p: SessionPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify({ sid: p.sid, cid: p.cid, v: p.v, last: p.last })).toString("base64url");
  return `${body}.${mac(body, secret).toString("base64url")}`;
}

/** The payload, or null on a bad signature, a malformed value, or more than 30 minutes idle. */
export function readSession(value: string | undefined, secret: string, now: number): SessionPayload | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = mac(body, secret);
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let p: unknown;
  try {
    p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof p !== "object" || p === null) return null;
  const { sid, cid, v, last } = p as Record<string, unknown>;
  if (typeof sid !== "string" || typeof cid !== "string" || typeof v !== "number" || typeof last !== "number") {
    return null;
  }
  if (now - last > IDLE_MS) return null;
  return { sid, cid, v, last };
}

export type SessionStudent = { studentId: string; classId: string; label: string };

/** The logged-in student, or null (no/invalid/idle cookie, unknown student, class logged out everywhere). */
export async function getStudent(
  store: Store,
  cookieValue: string | undefined,
  secret: string,
  now: number,
): Promise<SessionStudent | null> {
  const p = readSession(cookieValue, secret, now);
  if (!p) return null;
  const [cls, student] = await Promise.all([store.classById(p.cid), store.studentById(p.sid)]);
  if (!cls || !student || student.classId !== cls.id || cls.sessionVersion !== p.v) return null;
  return { studentId: student.id, classId: cls.id, label: studentLabel(cls.name, student.number) };
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: IDLE_MS / 1000,
  };
}
