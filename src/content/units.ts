import type { Unit } from "./schema";

/**
 * Keeps the first of any units that share a token in the same paragraph
 * (overlaps, nested units and exact duplicates). The reader can show only one
 * phrase per word, and validateContent rejects overlaps, so they are removed
 * before content reaches review or the site.
 */
export function dropOverlappingUnits<T extends Pick<Unit, "para" | "from" | "to">>(
  units: T[],
): { kept: T[]; dropped: T[] } {
  const kept: T[] = [];
  const dropped: T[] = [];
  for (const u of units) {
    const clash = kept.some((k) => k.para === u.para && u.from <= k.to && k.from <= u.to);
    (clash ? dropped : kept).push(u);
  }
  return { kept, dropped };
}
