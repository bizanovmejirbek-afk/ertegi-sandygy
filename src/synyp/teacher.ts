import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { serverEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getStore } from "./get-store";

export type Teacher = { id: string; email: string };

/** True when the e-mail is listed in ADMIN_EMAILS (case-insensitive). */
export function isAdmin(email: string): boolean {
  const env = serverEnv();
  if (!env) return false;
  const e = email.trim().toLowerCase();
  return e !== "" && env.adminEmails.includes(e);
}

/**
 * The signed-in teacher, verified with getClaims() (never getSession()), or null.
 * Upserts the teachers row so later tables can refer to it. Cached per request.
 */
export const getTeacher = cache(async (): Promise<Teacher | null> => {
  if (!serverEnv()) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return null;
  const id = data.claims.sub;
  const email = typeof data.claims.email === "string" ? data.claims.email.trim().toLowerCase() : "";
  if (!id || !email) return null;
  const store = getStore();
  if (store) await store.upsertTeacher(id, email);
  return { id, email };
});

/** The signed-in teacher, or a redirect to the teacher sign-in page. */
export async function requireTeacher(): Promise<Teacher> {
  const teacher = await getTeacher();
  if (!teacher) redirect("/mugalim/kiru");
  return teacher;
}
