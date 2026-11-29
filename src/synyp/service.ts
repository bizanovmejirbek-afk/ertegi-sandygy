import { AI_LIMITS } from "./store";
import { makeClassCode, makeSecret, normalizeCode, studentLabel, translitClassName } from "./codes";
import { hashSecret, verifySecret } from "./hash";
import type { ClassRow, Store } from "./store";

export class SynypError extends Error {
  constructor(public code: "bad-input" | "forbidden" | "not-found" | "no-code") {
    super(code);
    this.name = "SynypError";
  }
}

export const LOGIN_MESSAGES = {
  "no-class": "Мұндай сынып коды жоқ.",
  wrong: "Құпия сөз дұрыс емес.",
  locked: "Тым көп қате. 10 минуттан кейін қайталап көр.",
} as const;

const MAX_FAILURES = 5;
const CODE_TRIES = 50;
const WINDOW_MS = 10 * 60_000;

export async function createClass(
  store: Store,
  teacherId: string,
  name: string,
  count: number,
): Promise<{ class: ClassRow; secrets: { number: number; secret: string }[] }> {
  const trimmed = name.trim();
  if (
    trimmed.length < 1 || trimmed.length > 10 ||
    translitClassName(trimmed) === "" ||
    !Number.isInteger(count) || count < 1 || count > 40
  ) {
    throw new SynypError("bad-input");
  }

  let code: string | null = null;
  for (let i = 0; i < CODE_TRIES && code === null; i++) {
    const candidate = makeClassCode(trimmed, i);
    if (!(await store.codeTaken(candidate))) code = candidate;
  }
  if (code === null) throw new SynypError("no-code");

  const secrets = Array.from({ length: count }, (_, i) => ({ number: i + 1, secret: makeSecret() }));
  const hashes = await Promise.all(secrets.map((s) => hashSecret(s.secret)));
  const row = await store.insertClass(
    { teacherId, code, name: trimmed, studentCount: count },
    secrets.map((s, i) => ({ number: s.number, secretHash: hashes[i] })),
  );
  return { class: row, secrets };
}

export async function classForLogin(
  store: Store,
  code: string,
): Promise<{ id: string; name: string; studentCount: number } | null> {
  const c = await store.classByCode(normalizeCode(code));
  return c ? { id: c.id, name: c.name, studentCount: c.studentCount } : null;
}

export type LoginResult =
  | { ok: true; studentId: string; classId: string; label: string; sessionVersion: number }
  | { ok: false; reason: "no-class" | "wrong" | "locked" };

export async function studentLogin(
  store: Store,
  code: string,
  number: number,
  secret: string,
  now: Date = new Date(),
): Promise<LoginResult> {
  const cls = await store.classByCode(normalizeCode(code));
  if (!cls) return { ok: false, reason: "no-class" };
  if (!Number.isInteger(number) || number < 1 || number > cls.studentCount) {
    return { ok: false, reason: "wrong" };
  }
  const student = (await store.studentsOf(cls.id)).find((s) => s.number === number);
  if (!student) return { ok: false, reason: "wrong" };

  const recent = await store.failuresSince(student.id, new Date(now.getTime() - WINDOW_MS));
  if (recent >= MAX_FAILURES) return { ok: false, reason: "locked" };

  if (!(await verifySecret(secret, student.secretHash))) {
    await store.addFailure(student.id, now);
    return { ok: false, reason: "wrong" };
  }
  await store.clearFailures(student.id);
  return {
    ok: true,
    studentId: student.id,
    classId: cls.id,
    label: studentLabel(cls.name, student.number),
    sessionVersion: cls.sessionVersion,
  };
}

export async function resetSecret(store: Store, teacherId: string, studentId: string): Promise<string> {
  const student = await store.studentById(studentId);
  if (!student) throw new SynypError("not-found");
  const cls = await store.classById(student.classId);
  if (!cls || cls.teacherId !== teacherId) throw new SynypError("forbidden");
  const secret = makeSecret();
  await store.setSecretHash(studentId, await hashSecret(secret));
  await store.clearFailures(studentId);
  return secret;
}

export async function logoutAll(store: Store, teacherId: string, classId: string): Promise<void> {
  const cls = await store.classById(classId);
  if (!cls || cls.teacherId !== teacherId) throw new SynypError("forbidden");
  await store.bumpSessionVersion(classId);
}

/** Opens or closes the post-test of the teacher's own class. */
export async function setPostTest(store: Store, teacherId: string, classId: string, open: boolean): Promise<void> {
  const cls = await store.classById(classId);
  if (!cls || cls.teacherId !== teacherId) throw new SynypError("forbidden");
  await store.setPostTestOpen(classId, open);
}

/** The teacher may only lower the owl's limits for their own class: 0–5 per child, 0–150 per class. */
export async function setAiLimits(
  store: Store,
  teacherId: string,
  classId: string,
  perStudent: number,
  perClass: number,
): Promise<void> {
  const cls = await store.classById(classId);
  if (!cls || cls.teacherId !== teacherId) throw new SynypError("forbidden");
  const ok = (v: number, max: number) => Number.isInteger(v) && v >= 0 && v <= max;
  if (!ok(perStudent, AI_LIMITS.perStudentMax) || !ok(perClass, AI_LIMITS.perClassMax)) {
    throw new SynypError("bad-input");
  }
  await store.setClassAiLimits(classId, perStudent, perClass);
}
