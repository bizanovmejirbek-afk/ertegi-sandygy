import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MathUtils, Mesh, ShaderMaterial } from "three";
import { GLSL_NOISE, OUT, fbm1 } from "./kit";
import { DAY, type PaletteColorKey } from "./palette";

export type MountainUniforms = {
  uColor: { value: Color }; uSnow: { value: Color }; uHaze: { value: Color }; uNight: { value: number };
  uSnowLine: { value: number }; uBase: { value: number }; uAmp: { value: number };
};
export type MountainLayer = { mesh: Mesh; uniforms: MountainUniforms; key: PaletteColorKey };

const LAYERS: { d: number; amp: number; base: number; ridge: number; freq: number; snow: number; key: PaletteColorKey; seed: number }[] = [
  { d: 62, amp: 4.5, base: 0.4, ridge: 0.1, freq: 2.2, snow: 99, key: "m0", seed: 11 },
  { d: 96, amp: 11, base: 1.0, ridge: 0.45, freq: 3.0, snow: 99, key: "m1", seed: 23 },
  { d: 138, amp: 15, base: 2.0, ridge: 0.7, freq: 3.6, snow: 0.75, key: "m2", seed: 37 },
  { d: 190, amp: 24, base: 3.0, ridge: 0.85, freq: 3.2, snow: 0.6, key: "m3", seed: 53 },
];

/**
 * Four ridges of the Alatau, nearest first. Sun and moon light only the ridge edge (`aTop` = the crest height
 * above each column), so there are no vertical stripes. Snow on the two far ridges, mist at the foot.
 */
export function createMountains(): MountainLayer[] {
  return LAYERS.map((L, li) => {
    const S = 320, pos: number[] = [], shade: number[] = [], idx: number[] = [], tops: number[] = [], topA: number[] = [];
    for (let i = 0; i <= S; i++) {
      const u = i / S, xx = u * L.freq * 4 + L.seed;
      const f = fbm1(xx), r = 1 - Math.abs(fbm1(xx * 1.7 + 5) * 2 - 1);
      tops.push(L.base + L.amp * Math.pow((1 - L.ridge) * f + L.ridge * r, 1.6) * 1.6);
    }
    for (let i = 0; i <= S; i++) {
      const a = -1.75 + 3.5 * (i / S), x = Math.sin(a) * L.d, z = -Math.cos(a) * L.d + 6;
      const sl = tops[Math.min(S, i + 1)] - tops[Math.max(0, i - 1)];
      pos.push(x, tops[i], z, x, -8, z);
      const sh = MathUtils.clamp(sl * 1.4, -1, 1); shade.push(sh, sh); topA.push(tops[i], tops[i]);
      if (i < S) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
    geo.setAttribute("aShade", new Float32BufferAttribute(shade, 1));
    geo.setAttribute("aTop", new Float32BufferAttribute(topA, 1));
    geo.setIndex(idx);
    const uniforms: MountainUniforms = {
      uColor: { value: DAY[L.key].clone() }, uSnow: { value: DAY.snow.clone() }, uHaze: { value: DAY.haze.clone() }, uNight: { value: 0 },
      uSnowLine: { value: L.base + L.amp * L.snow * 1.6 }, uBase: { value: L.base }, uAmp: { value: L.amp },
    };
    const mesh = new Mesh(geo, new ShaderMaterial({
      uniforms, side: DoubleSide,
      vertexShader: `attribute float aShade, aTop; varying float vShade, vTop; varying vec3 vWorld; void main(){ vShade = aShade; vTop = aTop; vec4 w = modelMatrix * vec4(position,1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform vec3 uColor, uSnow, uHaze; uniform float uNight, uSnowLine, uBase, uAmp; varying float vShade, vTop; varying vec3 vWorld;
        ${GLSL_NOISE}
        void main(){
          float n = vn2(vWorld.xz * 0.25 + vWorld.y * 0.4);
          float ridge = 1.0 - smoothstep(0.0, uAmp * 0.45 + 1.0, vTop - vWorld.y + (n - 0.5) * 2.0);
          vec3 c = uColor * (1.0 + vShade * ridge * mix(0.16, 0.08, uNight));
          float snow = smoothstep(uSnowLine - 1.2, uSnowLine + 0.6, vWorld.y + (n - 0.5) * 3.0);
          c = mix(c, uSnow * (1.0 + vShade * 0.12), snow);
          float mist = 1.0 - smoothstep(uBase - 6.0, uBase + uAmp * 0.55, vWorld.y);
          c = mix(c, uHaze, mist * 0.45);
          gl_FragColor = vec4(c, 1.0);
          ${OUT}
        }`,
    }));
    mesh.renderOrder = -2 - li;
    return { mesh, uniforms, key: L.key };
  });
}
