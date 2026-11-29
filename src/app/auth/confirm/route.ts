import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNext } from "@/lib/safe-next";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Only links the app itself sends: the admin's invite and the password reset. Sign-up is off.
const TYPES: readonly EmailOtpType[] = ["invite", "recovery"];

/**
 * Link from the invite or password-reset e-mail: verifies token_hash + type, which sets the session cookies,
 * then sends the teacher on (only within /mugalim). Any failure → sign-in page with a notice.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const next = safeNext(params.get("next"));

  if (tokenHash && type && TYPES.includes(type)) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
      if (!error) redirect(next);
    }
  }
  redirect("/mugalim/kiru?qate=1");
}
