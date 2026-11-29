"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getTeacher, isAdmin } from "@/synyp/teacher";

const SENT = "Шақыру жіберілді.";
const FAILED = "Шақыру жіберілмеді. E-mail мекенжайын тексеріп, қайталап көріңіз.";

export type InviteState = { ok: boolean; message: string } | null;

async function siteUrl(): Promise<string> {
  const fixed = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (fixed) return fixed.replace(/\/+$/, "");
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  if (!host) throw new Error("no site origin");
  return `${proto}://${host}`;
}

/** Admin only: send a Supabase invite e-mail. Throws for anyone else, before any admin client exists. */
export async function inviteTeacher(email: string): Promise<void> {
  const env = serverEnv();
  const caller = await getTeacher();
  if (!env || !caller || !isAdmin(caller.email)) throw new Error("forbidden");

  const parsed = z.email().safeParse(email.trim().toLowerCase());
  if (!parsed.success) throw new Error("invalid e-mail");

  const redirectTo = `${await siteUrl()}/auth/confirm?next=/mugalim/qupiya-soz`;
  const admin = createSupabaseAdminClient(env);
  const { error } = await admin.auth.admin.inviteUserByEmail(parsed.data, { redirectTo });
  if (error) throw new Error(`invite failed: ${error.message}`);
}

/** Form wrapper for the admin page (useActionState). */
export async function inviteFormAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const email = formData.get("email");
  try {
    await inviteTeacher(typeof email === "string" ? email : "");
    return { ok: true, message: SENT };
  } catch (e) {
    if (e instanceof Error && e.message === "forbidden") throw e;
    return { ok: false, message: FAILED };
  }
}
