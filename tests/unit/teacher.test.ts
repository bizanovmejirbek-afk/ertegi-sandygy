import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
  const getClaims = vi.fn();
  const inviteUserByEmail = vi.fn();
  const resetPasswordForEmail = vi.fn();
  const upsertTeacher = vi.fn(async () => {});
  const teacherById = vi.fn(async (): Promise<{ id: string; email: string } | null> => null);
  return {
    getClaims,
    inviteUserByEmail,
    resetPasswordForEmail,
    upsertTeacher,
    teacherById,
    createServer: vi.fn(async () => ({ auth: { getClaims } })),
    createAdmin: vi.fn(() => ({ auth: { admin: { inviteUserByEmail }, resetPasswordForEmail } })),
    headers: vi.fn(async () => new Headers({ origin: "https://ertegi.example" })),
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: m.createServer,
  createSupabaseAdminClient: m.createAdmin,
}));
vi.mock("@/synyp/get-store", () => ({ getStore: () => ({ upsertTeacher: m.upsertTeacher, teacherById: m.teacherById }),
}));
vi.mock("next/headers", () => ({ headers: m.headers, cookies: vi.fn() }));

import { getTeacher, isAdmin } from "@/synyp/teacher";
import { inviteTeacher, resetTeacherPassword } from "@/app/admin/actions";
import { safeNext } from "@/lib/safe-next";

const ENV = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
  SUPABASE_SECRET_KEY: "sb_secret_x",
  SESSION_SECRET: "s".repeat(32),
  ADMIN_EMAILS: " Admin@Example.com , second@example.com ",
  NEXT_PUBLIC_SITE_URL: "",
};

function signedInAs(email: string | null) {
  m.getClaims.mockResolvedValue(
    email === null
      ? { data: null, error: null }
      : { data: { claims: { sub: "t-1", email } }, error: null },
  );
}

beforeEach(() => {
  for (const [k, v] of Object.entries(ENV)) vi.stubEnv(k, v);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", undefined as unknown as string);
  delete process.env.NEXT_PUBLIC_SITE_URL;
  vi.clearAllMocks();
  m.inviteUserByEmail.mockResolvedValue({ data: { user: { id: "new-id" } }, error: null });
  m.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  m.teacherById.mockResolvedValue(null);
});
afterEach(() => vi.unstubAllEnvs());

describe("isAdmin", () => {
  it("matches ADMIN_EMAILS case-insensitively and ignores spaces", () => {
    expect(isAdmin("admin@example.com")).toBe(true);
    expect(isAdmin("  ADMIN@EXAMPLE.COM ")).toBe(true);
    expect(isAdmin("Second@Example.com")).toBe(true);
  });

  it("refuses other e-mails and empty input", () => {
    expect(isAdmin("teacher@example.com")).toBe(false);
    expect(isAdmin("")).toBe(false);
  });

  it("is false when the class section is not configured", () => {
    vi.stubEnv("SUPABASE_SECRET_KEY", "");
    expect(isAdmin("admin@example.com")).toBe(false);
  });
});

describe("getTeacher", () => {
  it("returns the invited teacher (a teachers row exists) without writing", async () => {
    signedInAs("Teacher@Example.com");
    m.teacherById.mockResolvedValue({ id: "t-1", email: "teacher@example.com" });
    expect(await getTeacher()).toEqual({ id: "t-1", email: "teacher@example.com" });
    expect(m.teacherById).toHaveBeenCalledWith("t-1");
    expect(m.upsertTeacher).not.toHaveBeenCalled();
  });

  it("returns null for a signed-in user who was never invited (no teachers row)", async () => {
    signedInAs("stranger@example.com");
    expect(await getTeacher()).toBeNull();
    expect(m.upsertTeacher).not.toHaveBeenCalled();
  });

  it("creates the row for an ADMIN_EMAILS user on first sign-in (first admin)", async () => {
    signedInAs("Admin@Example.com");
    expect(await getTeacher()).toEqual({ id: "t-1", email: "admin@example.com" });
    expect(m.upsertTeacher).toHaveBeenCalledWith("t-1", "admin@example.com");
  });

  it("returns null when signed out", async () => {
    signedInAs(null);
    expect(await getTeacher()).toBeNull();
    expect(m.upsertTeacher).not.toHaveBeenCalled();
  });

  it("returns null without Supabase env and never builds a client", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect(await getTeacher()).toBeNull();
    expect(m.createServer).not.toHaveBeenCalled();
  });
});

describe("inviteTeacher", () => {
  it("throws for a signed-in non-admin and never creates the admin client", async () => {
    signedInAs("teacher@example.com");
    await expect(inviteTeacher("new@example.com")).rejects.toThrow();
    expect(m.createAdmin).not.toHaveBeenCalled();
    expect(m.inviteUserByEmail).not.toHaveBeenCalled();
  });

  it("throws when signed out and never creates the admin client", async () => {
    signedInAs(null);
    await expect(inviteTeacher("new@example.com")).rejects.toThrow();
    expect(m.createAdmin).not.toHaveBeenCalled();
  });

  it("invites with the confirm redirect for an admin (origin from the request)", async () => {
    signedInAs("admin@example.com");
    await inviteTeacher(" New@Example.com ");
    expect(m.inviteUserByEmail).toHaveBeenCalledWith("new@example.com", {
      redirectTo: "https://ertegi.example/auth/session?next=/mugalim/qupiya-soz",
    });
  });

  it("creates the teachers row with the invited user's id", async () => {
    signedInAs("admin@example.com");
    await inviteTeacher("new@example.com");
    expect(m.upsertTeacher).toHaveBeenCalledWith("new-id", "new@example.com");
  });

  it("prefers NEXT_PUBLIC_SITE_URL for the redirect", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://ertegi.kz/");
    signedInAs("admin@example.com");
    await inviteTeacher("new@example.com");
    expect(m.inviteUserByEmail).toHaveBeenCalledWith("new@example.com", {
      redirectTo: "https://ertegi.kz/auth/session?next=/mugalim/qupiya-soz",
    });
  });

  it("rejects a malformed e-mail without calling Supabase", async () => {
    signedInAs("admin@example.com");
    await expect(inviteTeacher("not-an-email")).rejects.toThrow();
    expect(m.inviteUserByEmail).not.toHaveBeenCalled();
  });

  it("throws when Supabase refuses the invite", async () => {
    signedInAs("admin@example.com");
    m.inviteUserByEmail.mockResolvedValue({ data: null, error: new Error("rate limit") });
    await expect(inviteTeacher("new@example.com")).rejects.toThrow();
  });
});

describe("resetTeacherPassword", () => {
  it("throws for a signed-in non-admin and never creates the admin client", async () => {
    signedInAs("teacher@example.com");
    m.teacherById.mockResolvedValue({ id: "t-1", email: "teacher@example.com" });
    await expect(resetTeacherPassword("other@example.com")).rejects.toThrow("forbidden");
    expect(m.createAdmin).not.toHaveBeenCalled();
    expect(m.resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it("throws when signed out", async () => {
    signedInAs(null);
    await expect(resetTeacherPassword("other@example.com")).rejects.toThrow("forbidden");
    expect(m.createAdmin).not.toHaveBeenCalled();
  });

  it("sends the recovery e-mail with the confirm redirect for an admin", async () => {
    signedInAs("admin@example.com");
    await resetTeacherPassword(" Teacher@Example.com ");
    expect(m.resetPasswordForEmail).toHaveBeenCalledWith("teacher@example.com", {
      redirectTo: "https://ertegi.example/auth/session?next=/mugalim/qupiya-soz",
    });
  });

  it("rejects a malformed e-mail and a Supabase error", async () => {
    signedInAs("admin@example.com");
    await expect(resetTeacherPassword("nope")).rejects.toThrow();
    expect(m.resetPasswordForEmail).not.toHaveBeenCalled();
    m.resetPasswordForEmail.mockResolvedValue({ data: null, error: new Error("rate limit") });
    await expect(resetTeacherPassword("teacher@example.com")).rejects.toThrow();
  });
});

describe("safeNext", () => {
  it.each(["/mugalim", "/mugalim/qupiya-soz", "/mugalim/synyp/1?x=2"])("keeps %s", (p) => {
    expect(safeNext(p)).toBe(p);
  });

  it.each([
    null,
    "",
    "https://evil.example/mugalim",
    "//evil.example/mugalim",
    "/\\evil.example",
    "/mugalim\\..\\evil",
    "/mugalimevil",
    "/admin",
    "/",
    "mugalim",
    "/mugalim/\n",
  ])("falls back to /mugalim for %j", (p) => {
    expect(safeNext(p)).toBe("/mugalim");
  });
});
