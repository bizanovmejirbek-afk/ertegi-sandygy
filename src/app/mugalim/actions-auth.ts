"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getTeacher } from "@/synyp/teacher";

export type FormState = { error: string } | null;

const BAD_LOGIN = "E-mail немесе құпия сөз қате.";
const SHORT_PASSWORD = "Құпия сөз кемінде 8 таңбадан тұруы керек.";
const SAVE_FAILED = "Құпия сөз сақталмады. Қайталап көріңіз.";

function field(formData: FormData, name: string): string {
  const v = formData.get(name);
  return typeof v === "string" ? v : "";
}

/** Teacher sign-in with e-mail and password. */
export async function signInTeacher(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = field(formData, "email").trim().toLowerCase();
  const password = field(formData, "password");
  if (!email || !password) return { error: BAD_LOGIN };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: BAD_LOGIN };
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: BAD_LOGIN };
  redirect("/mugalim");
}

/** New password for the signed-in teacher (first time from the invite link). */
export async function setTeacherPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const teacher = await getTeacher();
  if (!teacher) redirect("/mugalim/kiru");
  const password = field(formData, "password");
  if (password.length < 8) return { error: SHORT_PASSWORD };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { error: SAVE_FAILED };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: SAVE_FAILED };
  redirect("/mugalim");
}

/** Signs the teacher out on this device. */
export async function signOutTeacher(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  if (supabase) await supabase.auth.signOut({ scope: "local" });
  redirect("/mugalim/kiru");
}
