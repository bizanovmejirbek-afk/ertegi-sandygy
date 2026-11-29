import "server-only";

/**
 * True when a POST comes from our own pages. Browsers always send Origin on POST, so a missing Origin
 * and a missing Sec-Fetch-Site together mean a non-browser client, and CSRF needs a browser: allowed.
 */
export function sameOrigin(req: Request): boolean {
  const h = req.headers;
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  const origin = h.get("origin");
  if (origin !== null) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  const site = h.get("sec-fetch-site");
  return site === null || site === "same-origin";
}
