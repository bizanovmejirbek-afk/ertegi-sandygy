import "server-only";
import type { Store } from "./store";

export const RATE_MESSAGE = "Тым көп әрекет. Біраздан соң қайталап көр.";

/** Returns true when the window already holds `max` hits; otherwise records one hit and returns false. */
export async function limited(
  store: Store,
  key: string,
  max: number,
  windowMs: number,
  now: number,
): Promise<boolean> {
  const since = new Date(now - windowMs);
  const before = await store.hitsSince(key, since);
  if (before >= max) return true; // blocked requests are not recorded, so the lockout ends on schedule
  await store.hit(key, new Date(now));
  return false;
}

/** Client IP: first x-forwarded-for value, else x-real-ip, else "local". */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip")?.trim() || "local";
}
