"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getStore } from "@/synyp/get-store";
import { getTeacher, isAdmin } from "@/synyp/teacher";

const SENT = "Шақыру жіберілді.";
const FAILED = "Шақыру жіберілмеді. E-mail мекенжайын тексеріп, қайталап көріңіз.";
const RESET_SENT = "Құпия сөзді қалпына келтіру хаты жіберілді.";
const RESET_FAILED = "Хат жіберілмеді. Қайталап көріңіз.";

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

/** The server env when the caller is an admin; throws "forbidden" otherwise. */
async function requireAdmin() {
  const env = serverEnv();
  const caller = await getTeacher();
  if (!env || !caller || !isAdmin(caller.email)) throw new Error("forbidden");
  return env;
}

function parseEmail(email: string): string {
  const parsed = z.email().safeParse(email.trim().toLowerCase());
  if (!parsed.success) throw new Error("invalid e-mail");
  return parsed.data;
}

/**
 * Where the e-mail link lands. Supabase's default e-mail ({{ .ConfirmationURL }}) verifies on Supabase and
 * redirects here with the session in the URL fragment, which /auth/session reads in the browser.
 * (With custom SMTP templates built from {{ .TokenHash }}, /auth/confirm is used instead.)
 */
async function confirmRedirect(): Promise<string> {
  return `${await siteUrl()}/auth/session?next=/mugalim/qupiya-soz`;
}

/**
 * Admin only: send a Supabase invite e-mail and create the teachers row for the new user
 * (the only way, besides ADMIN_EMAILS, to become a teacher). Throws for anyone else,
 * before any admin client exists.
 */
export async function inviteTeacher(email: string): Promise<void> {
  const env = await requireAdmin();
  const address = parseEmail(email);
  const store = getStore();
  if (!store) throw new Error("not connected");

  const admin = createSupabaseAdminClient(env);
  const { data, error } = await admin.auth.admin.inviteUserByEmail(address, {
    redirectTo: await confirmRedirect(),
  });
  if (error) throw new Error(`invite failed: ${error.message}`);
  const id = data?.user?.id;
  if (!id) throw new Error("invite failed: no user id");
  await store.upsertTeacher(id, address);
}

/** Admin only: send a teacher the password-reset e-mail. Throws for anyone else. */
export async function resetTeacherPassword(email: string): Promise<void> {
  const env = await requireAdmin();
  const address = parseEmail(email);
  const admin = createSupabaseAdminClient(env);
  const { error } = await admin.auth.resetPasswordForEmail(address, { redirectTo: await confirmRedirect() });
  if (error) throw new Error(`reset failed: ${error.message}`);
}

/** Form wrapper for the «Құпия сөзді қалпына келтіру» button of one teacher row. */
export async function resetPasswordFormAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const email = formData.get("email");
  try {
    await resetTeacherPassword(typeof email === "string" ? email : "");
    return { ok: true, message: RESET_SENT };
  } catch (e) {
    if (e instanceof Error && e.message === "forbidden") throw e;
    return { ok: false, message: RESET_FAILED };
  }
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

const AI_SAVED = "Сақталды.";
const AI_BAD_SETTINGS = "Сандарды тексеріңіз: шек — 0 не одан көп бүтін сан, бюджет — 0 не одан көп.";
export type AiSettingsState = { ok: boolean; message: string } | null;

/** Admin only: the site-wide daily limit and monthly budget of «Ақылды үкі». */
export async function saveAiSettingsAction(_prev: AiSettingsState, form: FormData): Promise<AiSettingsState> {
  await requireAdmin();
  const store = getStore();
  if (!store) return { ok: false, message: AI_BAD_SETTINGS };
  const daily = Number(String(form.get("daily") ?? "").trim());
  const budget = Number(String(form.get("budget") ?? "").trim().replace(",", "."));
  if (!Number.isInteger(daily) || daily < 0 || !Number.isFinite(budget) || budget < 0 || budget > 1000) {
    return { ok: false, message: AI_BAD_SETTINGS };
  }
  await store.setAiSettings({ siteDailyLimit: daily, monthlyBudgetUsd: Math.round(budget * 100) / 100 });
  return { ok: true, message: AI_SAVED };
}
