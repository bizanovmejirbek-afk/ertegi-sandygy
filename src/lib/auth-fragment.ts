/** Link types the app itself sends: the admin's invite and the password reset. Sign-up is off. */
const TYPES = ["invite", "recovery"] as const;
export type LinkType = (typeof TYPES)[number];

export type AuthFragment =
  | { kind: "tokens"; accessToken: string; refreshToken: string; type: LinkType }
  | { kind: "error" }
  | { kind: "none" };

/**
 * Supabase's default e-mail link (`{{ .ConfirmationURL }}`) verifies the token on Supabase and then
 * redirects to our page with the session in the URL fragment: `#access_token=…&refresh_token=…&type=invite`,
 * or `#error=…` when the link has expired. The server never sees the fragment, so the browser reads it.
 */
export function parseAuthFragment(hash: string): AuthFragment {
  const raw = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!raw) return { kind: "none" };
  const p = new URLSearchParams(raw);
  if (p.has("error") || p.has("error_code")) return { kind: "error" };
  const accessToken = p.get("access_token");
  const refreshToken = p.get("refresh_token");
  const type = p.get("type");
  if (!accessToken || !refreshToken || !(TYPES as readonly string[]).includes(type ?? "")) return { kind: "error" };
  return { kind: "tokens", accessToken, refreshToken, type: type as LinkType };
}
