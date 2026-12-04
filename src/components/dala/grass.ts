import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, Matrix4,
  Quaternion, ShaderMaterial, Vector2, Vector3,
} from "three";
import { FOG_FRAG, type FogUniforms, GLSL_NOISE, OUT, noise1 } from "./kit";
import { DAY } from "./palette";
import { height, riverX } from "./terrain";
import { R } from "./yurt";

export type GrassUniforms = {
  uTime: { value: number }; uNight: { value: number };
  uBase: { value: Color }; uLush: { value: Color }; uDry: { value: Color }; uWave: { value: Color };
  uDoor: { value: Vector2 };
} & FogUniforms;

const VERT = `
      uniform float uTime; attribute float aSide, aRnd;
      varying float vH, vSide, vRnd, vWave; varying vec3 vWorld;
      ${GLSL_NOISE}
      void main(){
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        float h = position.y;
        vec2 wind = normalize(vec2(1.0, 0.35));
        float wave = sin(dot(wp.xz, wind) * 0.22 - uTime * 1.7 + vn2(wp.xz * 0.05) * 3.0) * 0.5 + 0.5;
        wave = pow(wave, 2.5);
        float flutter = sin(uTime * 3.1 + aRnd * 30.0 + wp.x) * 0.03;
        float bend = (0.12 + 0.42 * wave + flutter) * h * h;
        wp.xz += wind * bend; wp.y -= bend * bend * 0.35;
        vH = h; vSide = aSide; vRnd = aRnd; vWave = wave; vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`;

/** Tufts, dry golden patches, silver feather-grass (селеу), wind-wave sheen, drifting cloud shadows, door light. */
const FRAG = `
      uniform vec3 uBase, uLush, uDry, uWave, uFogColor; uniform float uFogNear, uFogFar, uNight, uTime; uniform vec2 uDoor;
      varying float vH, vSide, vRnd, vWave; varying vec3 vWorld;
      ${GLSL_NOISE}
      void main(){
        float patchN = vn2(vWorld.xz * 0.045) * 0.65 + vn2(vWorld.xz * 0.13) * 0.35;
        vec3 tip = mix(uLush, uDry, smoothstep(0.36, 0.66, patchN) * 0.9);
        tip = mix(tip, uLush * 1.1, smoothstep(0.35, 0.1, patchN) * 0.5);
        tip *= 0.84 + 0.3 * vRnd;
        tip = mix(tip, tip * vec3(1.1, 1.0, 0.7), step(0.55, fract(vRnd * 7.31)) * 0.45);
        tip = mix(tip, tip * vec3(0.85, 0.98, 1.05), step(0.75, fract(vRnd * 3.17)) * 0.5);
        vec3 c = mix(uBase, tip, smoothstep(0.0, 0.95, vH));
        c *= mix(0.78, 1.12, vSide);
        c *= mix(0.42, 1.0, smoothstep(0.0, 0.55, vH));
        c = mix(c, uWave * 0.92, step(0.91, vRnd) * smoothstep(0.55, 1.0, vH) * mix(0.3, 0.55, uNight));
        c += uWave * vWave * smoothstep(0.35, 1.0, vH) * mix(0.3, 0.12, uNight);
        float ao = smoothstep(2.3, 3.6, length(vWorld.xz));
        c *= mix(0.5, 1.0, ao);
        float cs = vn2(vWorld.xz * 0.035 + vec2(uTime * 0.05, uTime * 0.012)) * 0.7 + vn2(vWorld.xz * 0.09 + vec2(uTime * 0.07, 0.0)) * 0.3;
        c *= 1.0 - 0.3 * smoothstep(0.5, 0.7, cs) * (1.0 - uNight);
        float dl = uNight * exp(-distance(vWorld.xz, uDoor) * 0.55);
        c += vec3(1.0, 0.52, 0.2) * dl * 0.75 * (0.3 + vH);
        ${FOG_FRAG}
        gl_FragColor = vec4(c, 1.0);
        ${OUT}
      }`;

/** One tapered blade, 4 rows: a quad strip with a single tip vertex. */
function bladeGeometry() {
  const w = 0.028, segs = [[0, 1], [0.35, 0.88], [0.68, 0.6], [1, 0]];
  const pos: number[] = [], side: number[] = [], idx: number[] = [];
  segs.forEach(([y, s], k) => {
    if (k === segs.length - 1) { pos.push(0, y, 0); side.push(0.5); }
    else { pos.push(-w * s, y, 0, w * s, y, 0); side.push(0, 1); }
  });
  for (let k = 0; k < segs.length - 2; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const last = (segs.length - 2) * 2; idx.push(last, last + 1, last + 2);
  const blade = new BufferGeometry();
  blade.setAttribute("position", new Float32BufferAttribute(pos, 3));
  blade.setAttribute("aSide", new Float32BufferAttribute(side, 1));
  blade.setIndex(idx);
  return blade;
}

/** Instanced grass field in front of the camera, denser near it, kept off the yurt and the river. */
export function createGrass(blades: number, doorWorld: Vector3, fogU: FogUniforms): { mesh: InstancedMesh; uniforms: GrassUniforms } {
  const uniforms: GrassUniforms = {
    uTime: { value: 0 }, uNight: { value: 0 },
    uBase: { value: DAY.grassBase.clone() }, uLush: { value: DAY.grassLush.clone() }, uDry: { value: DAY.grassDry.clone() }, uWave: { value: DAY.waveTint.clone() },
    uDoor: { value: new Vector2(doorWorld.x, doorWorld.z) }, ...fogU,
  };
  const blade = bladeGeometry();
  const rnd = new Float32Array(blades);
  const n2 = (x: number, z: number) => (noise1(x * 1.3 + z * 0.7) + noise1(z * 1.1 - x * 0.5 + 17)) * 0.5;
  const mesh = new InstancedMesh(blade, new ShaderMaterial({ uniforms, side: DoubleSide, vertexShader: VERT, fragmentShader: FRAG }), blades);
  const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), p = new Vector3(), up = new Vector3(0, 1, 0);
  let i = 0, guard = 0;
  while (i < blades && guard++ < blades * 6) {
    const dist = 0.4 + 80 * Math.pow(Math.random(), 2.3);
    const z = 12.8 - dist;
    const x = -2.4 + (Math.random() * 2 - 1) * (4 + dist * 1.0);
    if (Math.hypot(x, z) < R + 0.3) continue;
    if (Math.abs(x - riverX(z)) < 1.6) continue;
    if (Math.random() > 0.3 + 0.95 * n2(x * 0.6 + 5, z * 0.6)) continue;
    p.set(x, height(x, z) - 0.02, z);
    q.setFromAxisAngle(up, Math.random() * Math.PI);
    const near = Math.max(0, 1 - dist / 6);
    const hgt = ((0.22 + Math.random() * 0.3) * (1 - near * 0.3) + dist * 0.006) * (0.6 + 0.8 * n2(x * 0.9, z * 0.9));
    const wid = (0.9 + Math.random() * 0.7) * (1 - near * 0.3) + dist * 0.03;
    s.set(wid, hgt, wid); m.compose(p, q, s); mesh.setMatrixAt(i, m); rnd[i] = Math.random(); i++;
  }
  mesh.count = i;
  blade.setAttribute("aRnd", new InstancedBufferAttribute(rnd, 1));
  mesh.frustumCulled = false;
  mesh.receiveShadow = false;
  return { mesh, uniforms };
}
