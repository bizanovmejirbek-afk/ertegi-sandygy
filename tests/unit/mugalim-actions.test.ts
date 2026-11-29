import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Store } from "@/synyp/store";

const m = vi.hoisted(() => ({
  teacher: { id: "t1", email: "t1@example.com" },
  store: null as Store | null,
  requireTeacher: vi.fn(),
}));

vi.mock("@/synyp/teacher", () => ({ requireTeacher: m.requireTeacher }));
vi.mock("@/synyp/get-store", () => ({ getStore: () => m.store }));

import { createClassAction, logoutAllAction, resetSecretAction, setPostTestAction } from "@/app/mugalim/actions";
import { createMemoryStore } from "@/synyp/memory-store";
import { createClass, studentLogin } from "@/synyp/service";

const NOT_YOURS = "Бұл сынып сізге тиесілі емес.";
const BAD_INPUT = "Сынып аты 1–10 таңба, оқушылар саны 1–40 болуы керек.";

/** A class that belongs to another teacher (t2). */
async function othersClass(store: Store) {
  const made = await createClass(store, "t2", "6А", 2);
  const students = await store.studentsOf(made.class.id);
  return { ...made, students };
}

beforeEach(() => {
  m.store = createMemoryStore();
  m.requireTeacher.mockReset();
  m.requireTeacher.mockImplementation(async () => m.teacher);
});

describe("createClassAction", () => {
  it("creates a class for the signed-in teacher and returns the plain secrets", async () => {
    const r = await createClassAction(" 5Б ", 3);
    if ("error" in r) throw new Error(r.error);
    expect(r.code).toMatch(/^[A-Z]+-5B\d*$/);
    expect(r.secrets.map((s) => s.number)).toEqual([1, 2, 3]);
    const cls = await m.store!.classById(r.classId);
    expect(cls).toMatchObject({ teacherId: "t1", name: "5Б", studentCount: 3, code: r.code });
    expect(await studentLogin(m.store!, r.code, 2, r.secrets[1].secret)).toMatchObject({ ok: true });
  });

  it("maps bad input to the Kazakh message", async () => {
    expect(await createClassAction("5Б", 41)).toEqual({ error: BAD_INPUT });
    expect(await createClassAction("", 5)).toEqual({ error: BAD_INPUT });
    expect(await createClassAction(42 as unknown as string, 5)).toEqual({ error: BAD_INPUT });
    expect(await createClassAction("5Б", "5" as unknown as number)).toEqual({ error: BAD_INPUT });
    expect(await m.store!.classesOf("t1")).toEqual([]);
  });

  it("says no free code was found when every code is taken", async () => {
    m.store!.codeTaken = async () => true;
    expect(await createClassAction("5Б", 3)).toEqual({ error: "Сынып коды табылмады. Қайталап көріңіз." });
  });

  it("any other failure is a generic «Сынып ашылмады» message, not a thrown error", async () => {
    m.store!.insertClass = async () => {
      throw new Error("classes: connection reset");
    };
    expect(await createClassAction("5Б", 3)).toEqual({ error: "Сынып ашылмады. Қайталап көріңіз." });
  });

  it("says the section is not connected when there is no store", async () => {
    m.store = null;
    expect(await createClassAction("5Б", 3)).toEqual({ error: "Сынып бөлімі әлі қосылмаған." });
  });

  it("does nothing when the teacher is not signed in (requireTeacher redirects)", async () => {
    m.requireTeacher.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(createClassAction("5Б", 3)).rejects.toThrow("NEXT_REDIRECT");
    await expect(resetSecretAction("x")).rejects.toThrow("NEXT_REDIRECT");
    await expect(logoutAllAction("x")).rejects.toThrow("NEXT_REDIRECT");
    await expect(setPostTestAction("x", true)).rejects.toThrow("NEXT_REDIRECT");
  });
});

describe("setPostTestAction", () => {
  it("opens and closes the post-test of the teacher's own class", async () => {
    const made = await createClass(m.store!, "t1", "5Б", 2);
    expect((await m.store!.classById(made.class.id))!.postTestOpen).toBe(false);
    expect(await setPostTestAction(made.class.id, true)).toEqual({ open: true });
    expect((await m.store!.classById(made.class.id))!.postTestOpen).toBe(true);
    expect(await setPostTestAction(made.class.id, false)).toEqual({ open: false });
    expect((await m.store!.classById(made.class.id))!.postTestOpen).toBe(false);
  });

  it("refuses another teacher's or an unknown class, and bad input", async () => {
    const other = await othersClass(m.store!);
    expect(await setPostTestAction(other.class.id, true)).toEqual({ error: NOT_YOURS });
    expect((await m.store!.classById(other.class.id))!.postTestOpen).toBe(false);
    expect(await setPostTestAction("nope", true)).toEqual({ error: NOT_YOURS });
    expect(await setPostTestAction(other.class.id, "yes" as unknown as boolean)).toEqual({ error: NOT_YOURS });
    m.store = null;
    expect(await setPostTestAction("c", true)).toEqual({ error: "Сынып бөлімі әлі қосылмаған." });
  });
});

describe("resetSecretAction", () => {
  it("refuses another teacher's student and keeps the old secret", async () => {
    const other = await othersClass(m.store!);
    const before = other.students[0].secretHash;
    expect(await resetSecretAction(other.students[0].id)).toEqual({ error: NOT_YOURS });
    expect((await m.store!.studentById(other.students[0].id))!.secretHash).toBe(before);
    expect(await studentLogin(m.store!, other.class.code, 1, other.secrets[0].secret)).toMatchObject({ ok: true });
  });

  it("refuses an unknown student", async () => {
    expect(await resetSecretAction("nope")).toEqual({ error: NOT_YOURS });
  });

  it("gives the owner a new secret with the student's number", async () => {
    const r = await createClassAction("5Б", 3);
    if ("error" in r) throw new Error(r.error);
    const s2 = (await m.store!.studentsOf(r.classId))[1];
    const res = await resetSecretAction(s2.id);
    if ("error" in res) throw new Error(res.error);
    expect(res.number).toBe(2);
    expect(await studentLogin(m.store!, r.code, 2, res.secret)).toMatchObject({ ok: true });
  });
});

describe("logoutAllAction", () => {
  it("refuses another teacher's class and leaves its sessions alone", async () => {
    const other = await othersClass(m.store!);
    expect(await logoutAllAction(other.class.id)).toEqual({ error: NOT_YOURS });
    expect((await m.store!.classById(other.class.id))!.sessionVersion).toBe(1);
    expect(await logoutAllAction("nope")).toEqual({ error: NOT_YOURS });
  });

  it("bumps the session version for the owner", async () => {
    const r = await createClassAction("5Б", 1);
    if ("error" in r) throw new Error(r.error);
    expect(await logoutAllAction(r.classId)).toEqual({ ok: true });
    expect((await m.store!.classById(r.classId))!.sessionVersion).toBe(2);
  });
});
