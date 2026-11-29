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

import { loadResults } from "@/app/mugalim/[classId]/load-results";
import { TEST_VERSION } from "@/content/test-schema";
import { createMemoryStore } from "@/synyp/memory-store";
import { createClass } from "@/synyp/service";

beforeEach(() => {
  m.store = createMemoryStore();
  vi.clearAllMocks();
});

describe("loadResults", () => {
  it("is a 404 for another teacher's class", async () => {
    const other = await createClass(m.store!, "t2", "6А", 1);
    await expect(loadResults(other.class.id)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(m.notFound).toHaveBeenCalled();
  });

  it("is null when the class section is not connected", async () => {
    m.store = null;
    expect(await loadResults("x")).toBeNull();
  });

  it("per student: tales read, all-time points, chest size, current-version tests; 0 for no activity", async () => {
    const s = m.store!;
    const made = await createClass(s, "t1", "5Б", 2);
    const [a] = await s.studentsOf(made.class.id);
    await s.startReading(a.id, "t-1", new Date());
    await s.markRead(a.id, "t-1", new Date());
    await s.startReading(a.id, "t-2", new Date()); // started, not finished
    await s.markRead(a.id, "t-3", new Date());
    await s.addWord(a.id, "w1");
    await s.addWord(a.id, "w2");
    await s.addWord(a.id, "w3");
    await s.addPoints(a.id, "read", "t-1", 10);
    await s.addPoints(a.id, "find", "x", 5);
    await s.saveTest(a.id, "pre", TEST_VERSION, [0, 1], 4, 10);
    await s.saveTest(a.id, "post", "v0-old", [0], 9, 10); // another version: ignored

    const r = await loadResults(made.class.id);
    expect(r?.cls.id).toBe(made.class.id);
    expect(r?.results).toEqual([
      { number: 1, talesRead: 2, points: 15, words: 3, pre: { score: 4, total: 10 } },
      { number: 2, talesRead: 0, points: 0, words: 0 },
    ]);
    // Never the student ids or hashes in what the client gets.
    expect(Object.keys(r!.results[1]).sort()).toEqual(["number", "points", "talesRead", "words"]);
  });
});
