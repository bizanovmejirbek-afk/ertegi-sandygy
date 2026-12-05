import type { Theme } from "@/lib/theme";

/** `?poster=day|night` (scripts/dala-posters.ts, run against `npm run dev`): only the scene, forced theme,
 *  camera at the yurt. Development only: in a production build the query is ignored (NODE_ENV is inlined
 *  at build time, so this is a constant `null` there). */
export function posterTheme(search: string): Theme | null {
  if (process.env.NODE_ENV === "production") return null;
  const p = new URLSearchParams(search).get("poster");
  return p === "day" || p === "night" ? p : null;
}
