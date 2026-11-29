import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Store } from "@/synyp/store";

const m = vi.hoisted(() => ({
  store: null as Store | null,
  requireTeacher: vi.fn(async () => ({ id: "t1", email: "t1@example.com" })),
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("@/synyp/teacher", () => ({ requireTeacher: m.requireTeacher }));
vi.mock("@/synyp/get-store", () => ({ getStore: () => m.store }));
vi.mock("@/lib/env", () => ({ serverEnv: () => (m.store ? {} : null) }));
vi.mock("next/navigation", () => ({ notFound: m.notFound }));

import { loadOwnClass } from "@/app/mugalim/[classId]/load-class";
import { createMemoryStore } from "@/synyp/memory-store";
import { createClass } from "@/synyp/service";

beforeEach(() => {
  m.store = createMemoryStore();
  vi.clearAllMocks();
});

describe("loadOwnClass (page-level ownership check)", () => {
  it("gives the owner the class and students without hashes", async () => {
    const made = await createClass(m.store!, "t1", "5Б", 2);
    const r = await loadOwnClass(made.class.id);
    expect(r?.cls.id).toBe(made.class.id);
    expect(r?.students.map((s) => s.number)).toEqual([1, 2]);
    expect(Object.keys(r!.students[0]).sort()).toEqual(["id", "number"]);
  });

  it("is a 404 for another teacher's class", async () => {
    const other = await createClass(m.store!, "t2", "6А", 1);
    await expect(loadOwnClass(other.class.id)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(m.notFound).toHaveBeenCalled();
  });

  it("is a 404 for an unknown class", async () => {
    await expect(loadOwnClass("nope")).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("is null when the class section is not connected", async () => {
    m.store = null;
    expect(await loadOwnClass("x")).toBeNull();
    expect(m.requireTeacher).not.toHaveBeenCalled();
  });
});
