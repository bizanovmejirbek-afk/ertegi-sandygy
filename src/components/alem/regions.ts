import type { People } from "@/content/schema";

/** The map picture's coordinate box (3:2). */
export const MAP_VIEW = { w: 1500, h: 1000 } as const;

/** Each people's land: four equal quarters, as the Gemini prompt places them. */
export const REGIONS: Record<People, { x: number; y: number; w: number; h: number }> = {
  tt: { x: 0, y: 0, w: 750, h: 500 },
  kz: { x: 750, y: 0, w: 750, h: 500 },
  uz: { x: 0, y: 500, w: 750, h: 500 },
  kg: { x: 750, y: 500, w: 750, h: 500 },
};
