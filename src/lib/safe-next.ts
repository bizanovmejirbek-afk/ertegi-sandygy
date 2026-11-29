const FALLBACK = "/mugalim";

/**
 * Where /auth/confirm may send the teacher after verifying the link: only a path inside
 * /mugalim on this site. Anything else (other hosts, protocol-relative, backslashes,
 * control characters) falls back to /mugalim, so the link cannot be an open redirect.
 */
export function safeNext(next: string | null | undefined): string {
  if (!next) return FALLBACK;
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return FALLBACK;
  if (next !== "/mugalim" && !next.startsWith("/mugalim/") && !next.startsWith("/mugalim?")) return FALLBACK;
  const base = "http://site.invalid";
  const url = new URL(next, base);
  if (url.origin !== base) return FALLBACK;
  return next;
}
