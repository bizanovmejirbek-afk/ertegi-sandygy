import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Points, ShaderMaterial, Sprite, SpriteMaterial, type Texture,
} from "three";
import { disc, tex } from "./kit";
import { DAY } from "./palette";
import type { PointsUniforms } from "./sky";
import { height } from "./terrain";
import { H, ROOF } from "./yurt";

export type Life = {
  fireflies: Points;
  flyU: PointsUniforms;
  /** Warm glow above the shanyrak at night. */
  holeGlow: Sprite;
  smoke: Sprite[];
  /** Smoke rises from the shanyrak and bends with the wind. */
  update(time: number, nightK: number, move: boolean): void;
};

/** Fireflies around the yurt, a thin wind-bent smoke plume and the shanyrak glow. */
export function createLife(pixelRatio: number, glowTex: Texture): Life {
  const flyU: PointsUniforms = { uTime: { value: 0 }, uNight: { value: 0 }, uPR: { value: pixelRatio } };
  const N = 170, pos = new Float32Array(N * 3), ph = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, r = 2.8 + Math.random() * 11, x = Math.cos(a) * r - 1, z = Math.sin(a) * r + 2;
    pos.set([x, height(x, z) + 0.25 + Math.random() * 1.5, z], i * 3); ph[i] = Math.random() * 10;
  }
  const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(pos, 3)); geo.setAttribute("aPhase", new BufferAttribute(ph, 1));
  const fireflies = new Points(geo, new ShaderMaterial({
    uniforms: flyU, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `attribute float aPhase; uniform float uTime, uNight, uPR; varying float vA;
      void main(){ vec3 p = position + vec3(sin(uTime * 0.5 + aPhase) * 0.5, sin(uTime * 0.8 + aPhase * 1.3) * 0.3, cos(uTime * 0.4 + aPhase) * 0.5);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float blink = pow(0.5 + 0.5 * sin(uTime * 1.7 + aPhase * 3.0), 3.0);
        gl_PointSize = (90.0 * uPR) / -mv.z; vA = uNight * blink; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vec3(1.6, 2.0, 0.9), a * a * vA);
#include <colorspace_fragment>
}`,
  }));
  fireflies.frustumCulled = false;

  const holeGlow = new Sprite(new SpriteMaterial({ map: glowTex, color: new Color(2.2, 1.3, 0.6), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
  holeGlow.position.set(0, H + ROOF + 0.2, 0); holeGlow.scale.setScalar(1.05);

  const smokeTex = tex(disc((g) => {
    for (let k = 0; k < 9; k++) {
      const x = 70 + Math.random() * 116, y = 70 + Math.random() * 116, s = 40 + Math.random() * 40;
      const r = g.createRadialGradient(x, y, 0, x, y, s); r.addColorStop(0, "rgba(255,255,255,.5)"); r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    }
  }));
  const smoke: Sprite[] = [];
  for (let i = 0; i < 16; i++) {
    const sp = new Sprite(new SpriteMaterial({ map: smokeTex, color: DAY.smoke.clone(), transparent: true, opacity: 0, depthWrite: false }));
    sp.userData.phase = i / 16; smoke.push(sp);
  }

  function update(time: number, nightK: number, move: boolean) {
    for (const s of smoke) {
      const p = (s.userData.phase + time * 0.045) % 1;
      s.position.set(Math.sin(p * 6 + s.userData.phase * 9) * 0.15 + p * p * 3.6, H + ROOF + 0.1 + p * 4.0, -p * 0.6);
      s.scale.setScalar(0.32 + p * 1.5);
      s.material.opacity = Math.sin(p * Math.PI) * (0.13 + 0.1 * nightK) * (move ? 1 : 0);
    }
  }

  return { fireflies, flyU, holeGlow, smoke, update };
}
