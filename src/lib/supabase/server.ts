import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { serverEnv, type ServerEnv } from "@/lib/env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers, bound to the
 * request cookies (publishable key, the teacher's own session). Null when not configured.
 * Create a new one per request.
 */
export async function createSupabaseServerClient() {
  const env = serverEnv();
  if (!env) return null;
  const cookieStore = await cookies();
  return createServerClient(env.supabaseUrl, env.publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component, where cookies are read-only:
          // the proxy refreshes the session instead.
        }
      },
    },
  });
}

/**
 * Admin client (secret key, `auth.admin.*`). Only create it after the caller passed `isAdmin`.
 */
export function createSupabaseAdminClient(env: ServerEnv) {
  return createClient(env.supabaseUrl, env.secretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
