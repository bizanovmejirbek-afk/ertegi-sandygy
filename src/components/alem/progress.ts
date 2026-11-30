import { PEOPLES } from "@/content/peoples";
import type { People } from "@/content/schema";

export type LandProgress = { read: number; total: number; share: number };

/**
 * How far a land on «Ертегі әлемі» is coloured: read / total of that people's tales.
 * `read = null` (logged out, not loaded, error) and a people with no tales are fully coloured.
 * Slugs that are not in `tales` are ignored.
 */
export function landProgress(
  tales: ReadonlyArray<{ slug: string; people: People }>,
  read: ReadonlySet<string> | null,
): Record<People, LandProgress> {
  const out = Object.fromEntries(PEOPLES.map((p) => [p, { read: 0, total: 0, share: 1 }])) as Record<
    People,
    LandProgress
  >;
  for (const t of tales) {
    out[t.people].total += 1;
    if (read?.has(t.slug)) out[t.people].read += 1;
  }
  if (read) for (const p of PEOPLES) if (out[p].total > 0) out[p].share = out[p].read / out[p].total;
  return out;
}
