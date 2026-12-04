import { CanvasTexture, Color, RepeatWrapping, SRGBColorSpace } from "three";

/* Small helpers shared by the scene modules: noise, shader snippets, canvas textures. */

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const hash1 = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
export const noise1 = (x: number) => {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash1(i) * (1 - u) + hash1(i + 1) * u;
};
export const fbm1 = (x: number, oct = 5) => {
  let v = 0, a = 0.5, f = 1;
  for (let o = 0; o < oct; o++) { v += a * noise1(x * f); f *= 2.03; a *= 0.5; }
  return v;
};

export const GLSL_NOISE = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }`;

/** Shared fog uniforms for the custom shaders; `uFogColor` is the scene fog's own Color. */
export type FogUniforms = {
  uFogColor: { value: Color };
  uFogNear: { value: number };
  uFogFar: { value: number };
};
export const FOG_FRAG = `float fd = distance(cameraPosition, vWorld); c = mix(c, uFogColor, smoothstep(uFogNear, uFogFar, fd));`;
/** Tone mapping and colour space, each include on its own line. */
export const OUT = `#include <tonemapping_fragment>\n#include <colorspace_fragment>`;

export function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

export const tex = (c: HTMLCanvasElement, wrap = false) => {
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  if (wrap) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
};

export const disc = (draw: (g: CanvasRenderingContext2D, s: number) => void, s = 256) => {
  const [c, g] = makeCanvas(s);
  draw(g, s);
  return c;
};
