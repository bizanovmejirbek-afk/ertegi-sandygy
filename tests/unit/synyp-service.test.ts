import { describe, expect, it } from "vitest";
import { createMemoryStore } from "@/synyp/memory-store";
import {
  LOGIN_MESSAGES, SynypError, classForLogin, createClass, logoutAll, resetSecret, studentLogin,
} from "@/synyp/service";

async function setup(name = "5Б", count = 3) {
  const store = createMemoryStore();
  await store.upsertTeacher("t1", "t@example.com");
  const made = await createClass(store, "t1", name, count);
  return { store, ...made };
}

describe("createClass", () => {
  it("returns count secrets, numbered 1..count, stored only as hashes", async () => {
    const { store, class: cls, secrets } = await setup("5Б", 4);
    expect(secrets.map((s) => s.number)).toEqual([1, 2, 3, 4]);
    expect(cls.studentCount).toBe(4);
    const rows = await store.studentsOf(cls.id);
    expect(rows.map((r) => r.number)).toEqual([1, 2, 3, 4]);
    for (const r of rows) {
      const s = secrets.find((x) => x.number === r.number)!;
      expect(r.secretHash).not.toBe(s.secret);
      expect(r.secretHash.startsWith("scrypt$")).toBe(true);
    }
  });

  it("rejects bad counts and names", async () => {
    const store = createMemoryStore();
    await expect(createClass(store, "t", "5Б", 0)).rejects.toMatchObject({ code: "bad-input" });
    await expect(createClass(store, "t", "5Б", 41)).rejects.toBeInstanceOf(SynypError);
    await expect(createClass(store, "t", "", 5)).rejects.toMatchObject({ code: "bad-input" });
    await expect(createClass(store, "t", "   ", 5)).rejects.toMatchObject({ code: "bad-input" });
    await expect(createClass(store, "t", "12345678901", 5)).rejects.toMatchObject({ code: "bad-input" });
    await expect(createClass(store, "t", "!!", 5)).rejects.toMatchObject({ code: "bad-input" });
  });

  it("keeps finding codes after many classes with the same name", async () => {
    const store = createMemoryStore();
    const codes = new Set<string>();
    // More than the old limit (~50 classes with one name).
    for (let i = 0; i < 60; i++) codes.add((await createClass(store, "t", "5Б", 1)).class.code);
    expect(codes.size).toBe(60);
  }, 30_000);

  it("gives up after 50 tries with a friendly SynypError", async () => {
    const store = createMemoryStore();
    let tries = 0;
    store.codeTaken = async () => {
      tries += 1;
      return true;
    };
    await expect(createClass(store, "t", "5Б", 1)).rejects.toMatchObject({ code: "no-code" });
    expect(tries).toBe(50);
    expect(await store.classesOf("t")).toEqual([]);
  });

  it("gives two classes with the same name different codes", async () => {
    const store = createMemoryStore();
    const a = await createClass(store, "t", "5Б", 1);
    const b = await createClass(store, "t", "5Б", 1);
    expect(a.class.code).not.toBe(b.class.code);
  });
});

describe("login", () => {
  it("works with a lowercase code and gives the label", async () => {
    const { store, class: cls, secrets } = await setup("5Б", 5);
    const found = await classForLogin(store, ` ${cls.code.toLowerCase()} `);
    expect(found).toEqual({ id: cls.id, name: "5Б", studentCount: 5 });
    const r = await studentLogin(store, cls.code.toLowerCase(), 3, secrets[2].secret);
    expect(r).toMatchObject({ ok: true, classId: cls.id, label: "5Б-03", sessionVersion: 1 });
  });

  it("unknown code and wrong secret", async () => {
    const { store, class: cls } = await setup();
    expect(await classForLogin(store, "NOPE-1")).toBeNull();
    expect(await studentLogin(store, "NOPE-1", 1, "x")).toEqual({ ok: false, reason: "no-class" });
    expect(await studentLogin(store, cls.code, 1, "wrong-11")).toEqual({ ok: false, reason: "wrong" });
  });

  it("number outside range is just wrong", async () => {
    const { store, class: cls, secrets } = await setup("5Б", 3);
    expect(await studentLogin(store, cls.code, 4, secrets[0].secret)).toEqual({ ok: false, reason: "wrong" });
    expect(await studentLogin(store, cls.code, 0, secrets[0].secret)).toEqual({ ok: false, reason: "wrong" });
  });

  it("locks after 5 wrong within 10 minutes", async () => {
    const { store, class: cls, secrets } = await setup();
    const t0 = new Date("2026-01-01T10:00:00Z");
    for (let i = 0; i < 5; i++) {
      expect(await studentLogin(store, cls.code, 1, "bad-11", t0)).toMatchObject({ reason: "wrong" });
    }
    const at = new Date(t0.getTime() + 5 * 60_000);
    expect(await studentLogin(store, cls.code, 1, secrets[0].secret, at)).toEqual({ ok: false, reason: "locked" });
  });

  it("unlocks after 10 minutes and clears failures", async () => {
    const { store, class: cls, secrets } = await setup();
    const t0 = new Date("2026-01-01T10:00:00Z");
    for (let i = 0; i < 5; i++) await studentLogin(store, cls.code, 1, "bad-11", t0);
    const later = new Date(t0.getTime() + 10 * 60_000 + 1000);
    expect(await studentLogin(store, cls.code, 1, secrets[0].secret, later)).toMatchObject({ ok: true });
    const sid = (await store.studentsOf(cls.id))[0].id;
    expect(await store.failuresSince(sid, new Date(0))).toBe(0);
  });

  it("other students are not locked", async () => {
    const { store, class: cls, secrets } = await setup();
    const t0 = new Date("2026-01-01T10:00:00Z");
    for (let i = 0; i < 5; i++) await studentLogin(store, cls.code, 1, "bad-11", t0);
    expect(await studentLogin(store, cls.code, 2, secrets[1].secret, t0)).toMatchObject({ ok: true });
  });
});

describe("teacher actions", () => {
  it("resetSecret replaces the secret; other teacher is forbidden", async () => {
    const { store, class: cls, secrets } = await setup();
    const sid = (await store.studentsOf(cls.id))[0].id;
    await expect(resetSecret(store, "t2", sid)).rejects.toMatchObject({ code: "forbidden" });
    const fresh = await resetSecret(store, "t1", sid);
    expect(await studentLogin(store, cls.code, 1, fresh)).toMatchObject({ ok: true });
    if (fresh !== secrets[0].secret) {
      expect(await studentLogin(store, cls.code, 1, secrets[0].secret)).toMatchObject({ reason: "wrong" });
    }
  });

  it("resetSecret on a missing student is not-found", async () => {
    const { store } = await setup();
    await expect(resetSecret(store, "t1", "nope")).rejects.toMatchObject({ code: "not-found" });
  });

  it("logoutAll bumps sessionVersion, only for the owner", async () => {
    const { store, class: cls, secrets } = await setup();
    await expect(logoutAll(store, "t2", cls.id)).rejects.toMatchObject({ code: "forbidden" });
    await logoutAll(store, "t1", cls.id);
    expect((await store.classById(cls.id))!.sessionVersion).toBe(2);
    expect(await studentLogin(store, cls.code, 1, secrets[0].secret)).toMatchObject({ ok: true, sessionVersion: 2 });
  });

  it("has Kazakh messages", () => {
    expect(LOGIN_MESSAGES.wrong).toBe("Құпия сөз дұрыс емес.");
  });
});
