"use server";

// Teacher actions. They never receive a child's name: only class name, count and ids.
import { NOT_CONNECTED } from "@/lib/env";
import { getStore } from "@/synyp/get-store";
import { SynypError, createClass, logoutAll, resetSecret, setAiLimits, setPostTest } from "@/synyp/service";
import { requireTeacher } from "@/synyp/teacher";

export type ActionError = { error: string };
export type Secret = { number: number; secret: string };
export type CreatedClass = { classId: string; code: string; secrets: Secret[] };

const BAD_INPUT = "Сынып аты 1–10 таңба, оқушылар саны 1–40 болуы керек.";
const NOT_YOURS = "Бұл сынып сізге тиесілі емес.";
const NO_CODE = "Сынып коды табылмады. Қайталап көріңіз.";
const NOT_CREATED = "Сынып ашылмады. Қайталап көріңіз.";

function friendly(e: unknown): ActionError {
  if (e instanceof SynypError) {
    if (e.code === "bad-input") return { error: BAD_INPUT };
    if (e.code === "no-code") return { error: NO_CODE };
    return { error: NOT_YOURS };
  }
  throw e;
}

/** Opens a class for the signed-in teacher. The plain secrets are returned once, for the local roster. */
export async function createClassAction(name: string, count: number): Promise<CreatedClass | ActionError> {
  const teacher = await requireTeacher();
  const store = getStore();
  if (!store) return { error: NOT_CONNECTED };
  if (typeof name !== "string" || typeof count !== "number") return { error: BAD_INPUT };
  try {
    const made = await createClass(store, teacher.id, name, count);
    return { classId: made.class.id, code: made.class.code, secrets: made.secrets };
  } catch (e) {
    // A database failure (or a code taken a moment ago) is not «Байланыс жоқ»: say it plainly.
    if (!(e instanceof SynypError)) return { error: NOT_CREATED };
    return friendly(e);
  }
}

/** New secret word for one student of the teacher's own class. */
export async function resetSecretAction(studentId: string): Promise<Secret | ActionError> {
  const teacher = await requireTeacher();
  const store = getStore();
  if (!store) return { error: NOT_CONNECTED };
  if (typeof studentId !== "string") return { error: NOT_YOURS };
  try {
    const secret = await resetSecret(store, teacher.id, studentId);
    const student = await store.studentById(studentId);
    if (!student) return { error: NOT_YOURS };
    return { number: student.number, secret };
  } catch (e) {
    return friendly(e);
  }
}

/** Ends every student session of the teacher's own class. */
export async function logoutAllAction(classId: string): Promise<{ ok: true } | ActionError> {
  const teacher = await requireTeacher();
  const store = getStore();
  if (!store) return { error: NOT_CONNECTED };
  if (typeof classId !== "string") return { error: NOT_YOURS };
  try {
    await logoutAll(store, teacher.id, classId);
    return { ok: true };
  } catch (e) {
    return friendly(e);
  }
}

/** Opens or closes the post-test (spec §7) for the teacher's own class. */
export async function setPostTestAction(classId: string, open: boolean): Promise<{ open: boolean } | ActionError> {
  const teacher = await requireTeacher();
  const store = getStore();
  if (!store) return { error: NOT_CONNECTED };
  if (typeof classId !== "string" || typeof open !== "boolean") return { error: NOT_YOURS };
  try {
    await setPostTest(store, teacher.id, classId, open);
    return { open };
  } catch (e) {
    return friendly(e);
  }
}

const AI_BAD = "Бір оқушыға 0–5, сыныпқа 0–150 сұрақ болуы керек.";

/** «Ақылды үкі» limits for the teacher's own class (they may only lower them). */
export async function setAiLimitsAction(
  classId: string,
  perStudent: number,
  perClass: number,
): Promise<{ perStudent: number; perClass: number } | ActionError> {
  const teacher = await requireTeacher();
  const store = getStore();
  if (!store) return { error: NOT_CONNECTED };
  if (typeof classId !== "string" || typeof perStudent !== "number" || typeof perClass !== "number") {
    return { error: AI_BAD };
  }
  try {
    await setAiLimits(store, teacher.id, classId, perStudent, perClass);
    return { perStudent, perClass };
  } catch (e) {
    if (e instanceof SynypError && e.code === "bad-input") return { error: AI_BAD };
    return friendly(e);
  }
}
