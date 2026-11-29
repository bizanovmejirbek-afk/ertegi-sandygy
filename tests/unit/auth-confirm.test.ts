import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const m = vi.hoisted(() => {
  const verifyOtp = vi.fn(async () => ({ error: null }));
  return {
    verifyOtp,
    createServer: vi.fn(async () => ({ auth: { verifyOtp } })),
    redirect: vi.fn((to: string) => {
      throw new Error(`REDIRECT ${to}`);
    }),
  };
});

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: m.createServer }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));

import { GET } from "@/app/auth/confirm/route";

const call = (query: string) =>
  GET(new NextRequest(`https://ertegi.example/auth/confirm?${query}`));

beforeEach(() => vi.clearAllMocks());

describe("/auth/confirm", () => {
  it.each(["invite", "recovery"])("verifies a %s link and goes on to next", async (type) => {
    await expect(call(`token_hash=h&type=${type}&next=/mugalim/qupiya-soz`)).rejects.toThrow(
      "REDIRECT /mugalim/qupiya-soz",
    );
    expect(m.verifyOtp).toHaveBeenCalledWith({ type, token_hash: "h" });
  });

  it.each(["signup", "magiclink", "email", "email_change"])(
    "refuses a %s link without verifying it",
    async (type) => {
      await expect(call(`token_hash=h&type=${type}`)).rejects.toThrow("REDIRECT /mugalim/kiru?qate=1");
      expect(m.verifyOtp).not.toHaveBeenCalled();
    },
  );
});
