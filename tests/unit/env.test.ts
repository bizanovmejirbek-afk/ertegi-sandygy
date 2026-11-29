import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NOT_CONNECTED, serverEnv, synypEnabled } from "@/lib/env";

const KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "SESSION_SECRET",
  "ADMIN_EMAILS",
] as const;

const FULL: Record<(typeof KEYS)[number], string> = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  SESSION_SECRET: "s".repeat(32),
  ADMIN_EMAILS: " Admin@Example.com , second@example.com ",
};

let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  for (const k of KEYS) delete process.env[k];
});

afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

function setAll() {
  for (const k of KEYS) process.env[k] = FULL[k];
}

describe("serverEnv", () => {
  it("returns the parsed env when all five vars are set", () => {
    setAll();
    expect(serverEnv()).toEqual({
      supabaseUrl: "https://abc.supabase.co",
      publishableKey: "sb_publishable_x",
      secretKey: "sb_secret_x",
      sessionSecret: "s".repeat(32),
      adminEmails: ["admin@example.com", "second@example.com"],
    });
    expect(synypEnabled()).toBe(true);
  });

  it.each(KEYS)("returns null when %s is missing", (key) => {
    setAll();
    delete process.env[key];
    expect(serverEnv()).toBeNull();
    expect(synypEnabled()).toBe(false);
  });

  it.each(KEYS)("returns null when %s is empty", (key) => {
    setAll();
    process.env[key] = "";
    expect(serverEnv()).toBeNull();
    expect(synypEnabled()).toBe(false);
  });

  it("throws when SESSION_SECRET is shorter than 32 characters", () => {
    setAll();
    process.env.SESSION_SECRET = "short";
    expect(() => serverEnv()).toThrow("SESSION_SECRET must be at least 32 characters");
  });

  it("exposes the not-connected message", () => {
    expect(NOT_CONNECTED).toBe("Сынып бөлімі әлі қосылмаған.");
  });
});
