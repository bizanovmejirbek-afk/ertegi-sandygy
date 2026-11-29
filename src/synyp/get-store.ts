import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { serverEnv } from "@/lib/env";
import { createMemoryStore, type MemorySeed } from "./memory-store";
import { createSupabaseStore } from "./supabase-store";
import type { Store } from "./store";

let memory: Store | null = null;
let supabase: { key: string; store: Store } | null = null;

/** Test hook: forget the cached singletons. */
export function resetStoreForTests(): void {
  memory = null;
  supabase = null;
}

/** Memory store (e2e), Supabase store, or null when the class section is not configured. */
export function getStore(): Store | null {
  if (process.env.SYNYP_STORE === "memory") {
    if (process.env.NODE_ENV === "production" && process.env.VERCEL) {
      throw new Error("SYNYP_STORE=memory is not allowed in production on Vercel");
    }
    if (!memory) {
      const seedPath = process.env.SYNYP_SEED;
      const seed = seedPath
        ? (JSON.parse(readFileSync(path.resolve(/*turbopackIgnore: true*/ process.cwd(), seedPath), "utf8")) as MemorySeed)
        : undefined;
      memory = createMemoryStore(seed);
    }
    return memory;
  }

  const env = serverEnv();
  if (!env) return null;
  const key = `${env.supabaseUrl}|${env.secretKey}`;
  if (!supabase || supabase.key !== key) {
    supabase = { key, store: createSupabaseStore(env.supabaseUrl, env.secretKey) };
  }
  return supabase.store;
}
