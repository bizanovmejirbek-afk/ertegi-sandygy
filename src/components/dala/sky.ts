import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, Group, Points, ShaderMaterial, SphereGeometry,
  Mesh, Sprite, SpriteMaterial, type Texture, Vector3,
} from "three";
import { disc, makeCanvas, noise1, tex } from "./kit";
import { DAY, SUN_DIR } from "./palette";

export type SkyUniforms = {
  uTop: { value: Color }; uHorizon: { value: Color }; uBottom: { value: Color }; uGlow: { value: Color };
  uSun: { value: Vector3 }; uNight: { value: number };
};
export type PointsUniforms = { uTime: { value: number }; uNight: { value: number }; uPR: { value: number } };

export type Sky = {
  /** Follows the camera: sky dome, stars, moon and clouds. */
  group: Group;
  eagle: Sprite;
  skyU: SkyUniforms;
  starU: PointsUniforms;
  moonMat: SpriteMaterial;
  haloMat: SpriteMaterial;
  eagleMat: SpriteMaterial;
  cloudMats: SpriteMaterial[];
  /** Soft white glow disc, shared with the shanyrak glow. */
  glowTex: Texture;
  setMoonDir(dir: Vector3): void;
  /** Clouds drift (only when motion is allowed), the eagle circles. */
  update(time: number, dt: number, move: boolean): void;
};

const SKY_FRAG = `
      uniform vec3 uTop, uHorizon, uBottom, uGlow, uSun; uniform float uNight; varying vec3 vDir;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float vn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        float y = vDir.y;
        vec3 c = mix(uHorizon, uTop, pow(smoothstep(-0.02, 0.7, y), 0.75));
        c = mix(uBottom, c, smoothstep(-0.2, 0.0, y));
        float s = max(dot(vDir, uSun), 0.0);
        c += uGlow * (pow(s, 5.0) * 0.35 + pow(s, 60.0) * 0.6) * (1.0 - uNight);
        c += uGlow * (1.0 - smoothstep(0.0, 0.3, y)) * (0.05 + 0.22 * pow(max(dot(normalize(vDir.xz + 1e-4), normalize(uSun.xz)), 0.0), 3.0)) * (1.0 - uNight);
        vec3 n = normalize(vec3(0.35, 0.55, -0.76));
        float band = exp(-pow(dot(vDir, n), 2.0) / 0.028);
        float cl = vn3(vDir * 7.0) * 0.55 + vn3(vDir * 19.0) * 0.3 + vn3(vDir * 45.0) * 0.15;
        c += uNight * band * (0.05 + 0.4 * cl * cl) * vec3(0.7, 0.72, 1.0) * smoothstep(0.0, 0.3, y);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;

function createStars(starU: PointsUniforms): Points {
  const N = 3600, pos = new Float32Array(N * 3), size = new Float32Array(N), phase = new Float32Array(N), col = new Float32Array(N * 3);
  const tints = [new Color("#ffffff"), new Color("#cbd8ff"), new Color("#ffe6bd"), new Color("#ffffff")];
  for (let i = 0; i < N; i++) {
    const y = Math.random() * 0.97 + 0.03, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(th) * r * 400, y * 400, Math.sin(th) * r * 400], i * 3);
    size[i] = 0.6 + Math.pow(Math.random(), 8) * 4; phase[i] = Math.random();
    const t = tints[(Math.random() * tints.length) | 0]; col.set([t.r, t.g, t.b], i * 3);
  }
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(pos, 3)); geo.setAttribute("aSize", new BufferAttribute(size, 1));
  geo.setAttribute("aPhase", new BufferAttribute(phase, 1)); geo.setAttribute("aColor", new BufferAttribute(col, 3));
  const stars = new Points(geo, new ShaderMaterial({
    uniforms: starU, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `attribute float aSize, aPhase; attribute vec3 aColor; uniform float uTime, uNight, uPR; varying float vA; varying vec3 vC;
      void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        float tw = 0.55 + 0.45 * sin(uTime * (0.7 + aPhase * 1.8) + aPhase * 40.0);
        gl_PointSize = aSize * uPR * (0.85 + 0.3 * tw) * 2.3; vA = uNight * (0.35 + 0.65 * tw) * 1.6; vC = aColor; }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC * 1.6, a * vA);
#include <colorspace_fragment>
}`,
  }));
  stars.renderOrder = -9;
  return stars;
}

function cloudCanvas(seed: number) {
  const [c, g] = makeCanvas(768, 320);
  const blobs: [number, number, number][] = [];
  for (let i = 0; i < 70; i++) {
    const u = Math.random(), x = 80 + u * 608, top = Math.sin(u * Math.PI) * (110 + 60 * noise1(u * 6 + seed));
    const y = 250 - Math.random() * top, s = 18 + Math.random() * 46 * (0.4 + Math.sin(u * Math.PI));
    blobs.push([x, y, s]);
  }
  blobs.sort((a, b) => b[1] - a[1]);
  for (const [x, y, s] of blobs) {
    const r = g.createRadialGradient(x - s * 0.25, y - s * 0.35, s * 0.1, x, y, s);
    r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.55, "rgba(250,251,255,.92)"); r.addColorStop(1, "rgba(232,238,248,0)");
    g.fillStyle = r; g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
  }
  g.globalCompositeOperation = "source-atop";
  const sh = g.createLinearGradient(0, 90, 0, 300); sh.addColorStop(0, "rgba(255,255,255,0)"); sh.addColorStop(1, "rgba(120,140,175,.55)");
  g.fillStyle = sh; g.fillRect(0, 0, 768, 320);
  return c;
}

/** Sky dome with sun glow and the Milky Way, 3600 twinkling stars, the moon with a halo, 12 clouds and an eagle. */
export function createSky(pixelRatio: number, moonDirection: Vector3): Sky {
  const group = new Group();
  const skyU: SkyUniforms = { uTop: { value: DAY.top.clone() }, uHorizon: { value: DAY.horizon.clone() }, uBottom: { value: DAY.bottom.clone() }, uGlow: { value: DAY.sunGlow.clone() }, uSun: { value: SUN_DIR }, uNight: { value: 0 } };
  const sky = new Mesh(new SphereGeometry(500, 48, 24), new ShaderMaterial({
    uniforms: skyU, side: BackSide, depthWrite: false, depthTest: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: SKY_FRAG,
  }));
  sky.renderOrder = -10; group.add(sky);

  const starU: PointsUniforms = { uTime: { value: 0 }, uNight: { value: 0 }, uPR: { value: pixelRatio } };
  group.add(createStars(starU));

  const glowTex = tex(disc((g) => { const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.22, "rgba(255,255,255,.32)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 256, 256); }));
  const moonTex = tex(disc((g) => {
    const r = g.createRadialGradient(108, 102, 8, 128, 128, 122); r.addColorStop(0, "#fffdf4"); r.addColorStop(1, "#d8d3c4");
    g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.fillStyle = r; g.fill(); g.save(); g.clip();
    for (let k = 0; k < 26; k++) { const x = 30 + Math.random() * 196, y = 30 + Math.random() * 196, s = 4 + Math.pow(Math.random(), 2) * 26; g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fillStyle = `rgba(140,136,124,${0.12 + Math.random() * 0.22})`; g.fill(); }
    g.restore();
  }));
  const moonMat = new SpriteMaterial({ map: moonTex, color: new Color(1.6, 1.6, 1.55), transparent: true, opacity: 0, fog: false, depthWrite: false });
  const haloMat = new SpriteMaterial({ map: glowTex, color: "#a9bcff", transparent: true, opacity: 0, fog: false, depthWrite: false, blending: AdditiveBlending });
  const moon = new Sprite(moonMat); moon.scale.setScalar(30); moon.renderOrder = -8; group.add(moon);
  const halo = new Sprite(haloMat); halo.scale.setScalar(115); halo.renderOrder = -8; group.add(halo);
  const setMoonDir = (dir: Vector3) => { moon.position.copy(dir).multiplyScalar(330); halo.position.copy(moon.position); };
  setMoonDir(moonDirection);

  const cloudMats = [0, 1, 2].map((k) => new SpriteMaterial({ map: tex(cloudCanvas(k * 7.3)), transparent: true, opacity: 1, fog: false, depthWrite: false }));
  const clouds: Sprite[] = [];
  for (let i = 0; i < 12; i++) {
    const s = new Sprite(cloudMats[i % 3]);
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, dist = 210 + Math.random() * 120;
    s.position.set(Math.cos(ang) * dist, 34 + Math.random() * 50, Math.sin(ang) * dist);
    const w = 45 + Math.random() * 55; s.scale.set(w, w * 0.42, 1); s.renderOrder = -7;
    s.userData.speed = 0.5 + Math.random() * 0.7; clouds.push(s); group.add(s);
  }

  const eagleMat = new SpriteMaterial({
    map: tex(disc((g) => {
      g.fillStyle = "#26232b"; g.translate(128, 128);
      g.beginPath(); g.moveTo(0, -6); g.bezierCurveTo(-30, -26, -70, -20, -118, -2); g.bezierCurveTo(-80, -6, -50, 2, -18, 8);
      g.lineTo(-8, 22); g.lineTo(0, 30); g.lineTo(8, 22); g.lineTo(18, 8);
      g.bezierCurveTo(50, 2, 80, -6, 118, -2); g.bezierCurveTo(70, -20, 30, -26, 0, -6); g.fill();
    })),
    transparent: true, opacity: 0.85, fog: false, depthWrite: false,
  });
  const eagle = new Sprite(eagleMat); eagle.scale.set(4.2, 4.2, 1);

  function update(time: number, dt: number, move: boolean) {
    if (move) for (const s of clouds) { s.position.x += s.userData.speed * dt; if (s.position.x > 300) s.position.x = -300; }
    const ea = time * 0.09;
    eagle.position.set(-14 + Math.cos(ea) * 22, 26 + Math.sin(time * 0.3) * 1.5, -70 + Math.sin(ea) * 10);
    eagleMat.rotation = Math.sin(ea) * 0.15;
  }

  return { group, eagle, skyU, starU, moonMat, haloMat, eagleMat, cloudMats, glowTex, setMoonDir, update };
}
