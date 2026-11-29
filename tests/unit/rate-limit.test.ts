import { describe, expect, it } from "vitest";
import { createMemoryStore } from "@/synyp/memory-store";
import { limited } from "@/synyp/rate-limit";

const T0 = Date.UTC(2026, 10, 29, 9, 0, 0);
const WIN = 10 * 60 * 1000;

describe("limited", () => {
  it("allows 30 hits, blocks the 31st inside the window, allows again after it", async () => {
    const store = createMemoryStore();
    for (let i = 0; i < 30; i++) expect(await limited(store, "kiru:1.2.3.4", 30, WIN, T0 + i)).toBe(false);
    expect(await limited(store, "kiru:1.2.3.4", 30, WIN, T0 + 31)).toBe(true);
    expect(await limited(store, "kiru:5.6.7.8", 30, WIN, T0 + 31)).toBe(false);
    expect(await limited(store, "kiru:1.2.3.4", 30, WIN, T0 + WIN + 100)).toBe(false);
  });
});
