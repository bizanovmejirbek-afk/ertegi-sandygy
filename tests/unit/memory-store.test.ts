import { describe, expect, it } from "vitest";
import { createMemoryStore } from "@/synyp/memory-store";

const cls = { teacherId: "t", code: "ALMA-5B", name: "5Б", studentCount: 2 };
const rows = [{ number: 2, secretHash: "b" }, { number: 1, secretHash: "a" }];

describe("memory store contract", () => {
  it("insertClass throws on a duplicate code and adds nothing", async () => {
    const s = createMemoryStore();
    await s.insertClass(cls, rows);
    await expect(s.insertClass({ ...cls, name: "other" }, rows)).rejects.toThrow();
    expect(await s.classesOf("t")).toHaveLength(1);
  });

  it("setSecretHash and bumpSessionVersion throw not found for a missing id", async () => {
    const s = createMemoryStore();
    await expect(s.setSecretHash("nope", "h")).rejects.toThrow("not found");
    await expect(s.bumpSessionVersion("nope")).rejects.toThrow("not found");
  });

  it("studentsOf is ordered by number; failuresSince includes the boundary", async () => {
    const s = createMemoryStore();
    const c = await s.insertClass(cls, rows);
    expect((await s.studentsOf(c.id)).map((x) => x.number)).toEqual([1, 2]);
    const at = new Date("2026-01-01T00:00:00Z");
    await s.addFailure("x", at);
    expect(await s.failuresSince("x", at)).toBe(1);
    expect(await s.failuresSince("x", new Date(at.getTime() + 1))).toBe(0);
  });

  it("teacherById returns the upserted teacher, null for an unknown id", async () => {
    const s = createMemoryStore();
    expect(await s.teacherById("t")).toBeNull();
    await s.upsertTeacher("t", "a@example.com");
    expect(await s.teacherById("t")).toEqual({ id: "t", email: "a@example.com" });
    await s.upsertTeacher("t", "b@example.com");
    expect(await s.teacherById("t")).toEqual({ id: "t", email: "b@example.com" });
  });
});
