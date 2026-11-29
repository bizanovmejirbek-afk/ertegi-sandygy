import { describe, expect, it } from "vitest";
import { fetchAll } from "@/synyp/paging";

describe("fetchAll", () => {
  it("reads 1000, 1000, 3 rows as 2003", async () => {
    const all = Array.from({ length: 2003 }, (_, i) => i);
    const calls: [number, number][] = [];
    const rows = await fetchAll<number>("t", async (from, to) => {
      calls.push([from, to]);
      return { data: all.slice(from, to + 1), error: null };
    });
    expect(rows).toEqual(all);
    expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it("stops after an exact-multiple final empty page and throws on error", async () => {
    const rows = await fetchAll<number>("t", async (from) => ({
      data: from === 0 ? Array.from({ length: 1000 }, (_, i) => i) : [], error: null,
    }));
    expect(rows).toHaveLength(1000);
    await expect(fetchAll("t", async () => ({ data: null, error: { message: "boom" } }))).rejects.toThrow("t: boom");
  });
});
