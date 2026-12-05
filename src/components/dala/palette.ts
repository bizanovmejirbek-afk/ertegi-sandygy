import { Color, Vector3 } from "three";

/** Day and night colours and light levels of the scene, exactly as in the approved prototype. */
export type Palette = {
  top: Color; horizon: Color; bottom: Color; sunGlow: Color;
  fog: Color; fogNear: number; fogFar: number;
  hemiSky: Color; hemiGround: Color; hemiI: number; dir: Color; dirI: number;
  grassBase: Color; grassLush: Color; grassDry: Color; waveTint: Color;
  water: Color; cloudLit: Color; cloudShade: Color; cloudO: number;
  m0: Color; m1: Color; m2: Color; m3: Color; snow: Color; haze: Color;
  smoke: Color; bloomS: number; bloomT: number; exposure: number;
};
export type PaletteColorKey = { [K in keyof Palette]: Palette[K] extends Color ? K : never }[keyof Palette];

const C = (h: string) => new Color(h);

export const DAY: Readonly<Palette> = {
  top: C("#3b7cc4"), horizon: C("#cfe2ee"), bottom: C("#a9bf8c"), sunGlow: C("#ffefc6"),
  fog: C("#cddfe8"), fogNear: 45, fogFar: 340,
  hemiSky: C("#d9ecff"), hemiGround: C("#5f7a33"), hemiI: 1.25, dir: C("#ffe7c2"), dirI: 3.2,
  grassBase: C("#1c3010"), grassLush: C("#5a823b"), grassDry: C("#bfa962"), waveTint: C("#f7f0d4"),
  water: C("#8fc7df"), cloudLit: C("#ffffff"), cloudShade: C("#b6c3d9"), cloudO: 1,
  m0: C("#55744a"), m1: C("#677f9a"), m2: C("#8399b5"), m3: C("#9fb2cc"), snow: C("#f7f9ff"), haze: C("#c9dbe7"),
  smoke: C("#f4f1ea"), bloomS: 0.14, bloomT: 0.95, exposure: 1.0,
};

export const NIGHT: Readonly<Palette> = {
  top: C("#030719"), horizon: C("#1a2a5e"), bottom: C("#080f24"), sunGlow: C("#000000"),
  fog: C("#0f1a3c"), fogNear: 20, fogFar: 170,
  hemiSky: C("#3a52a8"), hemiGround: C("#070b18"), hemiI: 0.55, dir: C("#9fb2ff"), dirI: 0.75,
  grassBase: C("#02070a"), grassLush: C("#1f4249"), grassDry: C("#2a3f4f"), waveTint: C("#8ea6f0"),
  water: C("#1b3164"), cloudLit: C("#3c4a80"), cloudShade: C("#141c3c"), cloudO: 0.55,
  m0: C("#0b1430"), m1: C("#101b3d"), m2: C("#17244e"), m3: C("#1f2e5d"), snow: C("#6f80b8"), haze: C("#1b2a5a"),
  smoke: C("#5d6ea8"), bloomS: 0.6, bloomT: 0.68, exposure: 1.12,
};

const KEYS = Object.keys(DAY) as (keyof Palette)[];

/**
 * Day (k=0) to night (k=1). Colours are mixed like the prototype's `lerpColors` (linear working space).
 * Pass `out` to reuse one object every frame instead of allocating.
 */
export function lerpPalette(k: number, out?: Palette): Palette {
  const p = out ?? (Object.fromEntries(KEYS.map((key) => [key, DAY[key] instanceof Color ? new Color() : 0])) as Palette);
  const rec = p as Record<keyof Palette, Color | number>;
  for (const key of KEYS) {
    const d = DAY[key], n = NIGHT[key];
    if (d instanceof Color) (rec[key] as Color).lerpColors(d, n as Color, k);
    else rec[key] = d + ((n as number) - d) * k;
  }
  return p;
}

export const SUN_DIR = new Vector3(-0.86, 0.42, -0.28).normalize();

/** The moon sits over the yurt on the right; on tall screens it moves in so it stays in frame. */
export function moonDir(aspect: number): Vector3 {
  return (aspect < 0.9 ? new Vector3(0.12, 0.42, -0.9) : new Vector3(0.36, 0.24, -0.9)).normalize();
}
