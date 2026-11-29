import "server-only";

export const NOT_CONNECTED = "Сынып бөлімі әлі қосылмаған.";

export type ServerEnv = {
  supabaseUrl: string;
  publishableKey: string;
  secretKey: string;
  sessionSecret: string;
  adminEmails: string[];
};

/** Reads process.env at call time. Returns null when the class section is not configured. */
export function serverEnv(): ServerEnv | null {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  const sessionSecret = process.env.SESSION_SECRET;
  const admins = process.env.ADMIN_EMAILS;

  if (!supabaseUrl || !publishableKey || !secretKey || !sessionSecret || !admins) return null;
  if (sessionSecret.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters");
  }

  return {
    supabaseUrl,
    publishableKey,
    secretKey,
    sessionSecret,
    adminEmails: admins
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  };
}

export function synypEnabled(): boolean {
  return serverEnv() !== null;
}
