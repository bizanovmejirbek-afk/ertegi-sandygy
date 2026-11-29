import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getStore, resetStoreForTests } from "@/synyp/get-store";

const KEYS = [
  "SYNYP_STORE", "SYNYP_SEED", "NODE_ENV", "VERCEL",
  "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY", "SESSION_SECRET", "ADMIN_EMAILS",
];
let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  for (const k of KEYS) vi.stubEnv(k, undefined as unknown as string);
  for (const k of KEYS) delete process.env[k];
  resetStoreForTests();
});
afterEach(() => {
  vi.unstubAllEnvs();
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  resetStoreForTests();
});

describe("getStore", () => {
  it("memory mode serves the seeded class", async () => {
    process.env.SYNYP_STORE = "memory";
    process.env.SYNYP_SEED = "tests/fixtures/synyp-seed.json";
    const store = getStore();
    expect((await store!.classByCode("ALMA-5B"))?.id).toBe("c1");
    expect(getStore()).toBe(store);
  });

  it("memory mode without a seed file is an empty store", async () => {
    process.env.SYNYP_STORE = "memory";
    expect(await getStore()!.classByCode("ALMA-5B")).toBeNull();
  });

  it("returns null when nothing is configured", () => {
    expect(getStore()).toBeNull();
  });

  it("refuses memory mode in production on Vercel", () => {
    process.env.SYNYP_STORE = "memory";
    vi.stubEnv("NODE_ENV", "production");
    process.env.VERCEL = "1";
    expect(() => getStore()).toThrow();
  });
});
