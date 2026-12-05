import { BufferGeometry, Color, Float32BufferAttribute, Mesh, ShaderMaterial } from "three";
import { FOG_FRAG, type FogUniforms, OUT } from "./kit";
import { DAY } from "./palette";
import { baseHeight, riverX } from "./terrain";

export type WaterUniforms = { uTime: { value: number }; uNight: { value: number }; uColor: { value: Color }; uSky: { value: Color } } & FogUniforms;

/** A ribbon along the river line with soft banks and moving glints. */
export function createRiver(fogU: FogUniforms): { mesh: Mesh; uniforms: WaterUniforms } {
  const uniforms: WaterUniforms = { uTime: { value: 0 }, uNight: { value: 0 }, uColor: { value: DAY.water.clone() }, uSky: { value: DAY.horizon.clone() }, ...fogU };
  const N = 200, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const z = 30 - (i / N) * 200, x = riverX(z), dx = riverX(z - 0.5) - riverX(z + 0.5), l = Math.hypot(1, dx), nx = 1 / l, nz = dx / l, y = baseHeight(x, z) - 0.18;
    for (const sd of [-1, 1]) { pos.push(x + sd * 1.45 * nx, y, z + sd * 1.45 * nz); uv.push(sd < 0 ? 0 : 1, i / N); }
    if (i < N) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mesh = new Mesh(geo, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vUv; varying vec3 vWorld; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uTime, uNight; uniform vec3 uColor, uSky, uFogColor; uniform float uFogNear, uFogFar;
      varying vec2 vUv; varying vec3 vWorld;
      void main(){
        float edge = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
        float w = sin(vUv.y * 300.0 - uTime * 2.2 + sin(vUv.x * 8.0 + uTime * 0.7) * 2.2) * 0.5 + 0.5;
        float spark = pow(w, 22.0) * (0.7 - 0.3 * uNight);
        vec3 c = mix(uColor, uSky, 0.35 + 0.25 * (1.0 - edge));
        c += spark * mix(vec3(1.0, 0.97, 0.88), vec3(0.75, 0.82, 1.0), uNight);
        ${FOG_FRAG}
        gl_FragColor = vec4(c, 0.15 + 0.82 * edge);
        ${OUT}
      }`,
  }));
  return { mesh, uniforms };
}
