import "server-only";
import type { Store } from "./store";

export const RATE_MESSAGE = "Тым көп әрекет. Біраздан соң қайталап көр.";

/** Records one hit under `key` and returns true when the window already held `max` or more hits. */
export async function limited(
  store: Store,
  key: string,
  max: number,
  windowMs: number,
  now: number,
): Promise<boolean> {
  const since = new Date(now - windowMs);
  const before = await store.hitsSince(key, since);
  await store.hit(key, new Date(now));
  return before >= max;
}

/** Client IP: first x-forwarded-for value, else x-real-ip, else "local". */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.headers.get("x-real-ip")?.trim() || "local";
}
