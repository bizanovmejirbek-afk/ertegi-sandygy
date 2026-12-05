import {
  ACESFilmicToneMapping, Clock, DirectionalLight, Fog, HalfFloatType, HemisphereLight, type Material, type Mesh,
  PCFSoftShadowMap, PerspectiveCamera, PointLight, Scene, SRGBColorSpace, type Texture, Vector2, Vector3,
  WebGLRenderer, WebGLRenderTarget,
} from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { HorizontalTiltShiftShader } from "three/examples/jsm/shaders/HorizontalTiltShiftShader.js";
import { VerticalTiltShiftShader } from "three/examples/jsm/shaders/VerticalTiltShiftShader.js";
import { createGrass } from "./grass";
import type { FogUniforms } from "./kit";
import { createLife } from "./life";
import { createMountains } from "./mountains";
import { DAY, lerpPalette, moonDir, SUN_DIR } from "./palette";
import { FpsGovernor, type Quality } from "./quality";
import { createRiver } from "./river";
import { createSky } from "./sky";
import { createGround } from "./terrain";
import { createTulips } from "./tulips";
import { createYurt } from "./yurt";

/** Thrown when the browser gives no WebGL 2 context. */
export class NoWebGLError extends Error {
  constructor() {
    super("WebGL 2 is not available");
    this.name = "NoWebGLError";
  }
}

export type SceneOptions = {
  quality: Quality;
  reducedMotion: boolean;
  night: boolean;
  /**
   * `skipIntro` means "the intro is no longer awaited":
   * - true at mount: the camera starts at the yurt;
   * - false at mount: the camera waits in the sky;
   * - false→true: the camera flies in (the owner calls `playIntro()`).
   */
  skipIntro: boolean;
  /** The frame rate stayed too low even with shadows off and half the grass: show the poster instead. */
  onFallback?: () => void;
};

export type SceneHandle = {
  setNight(n: boolean): void;
  /** Camera move from the sky down to the yurt (4.5 s). Does nothing if it already ran. */
  playIntro(): void;
  pause(): void;
  resume(): void;
  dispose(): void;
};

/** Exactly what three.js 0.170 asks for (it always requests `alpha: true`), so the context we probe is the one it uses. */
const CONTEXT_ATTRS: WebGLContextAttributes = {
  alpha: true, depth: true, stencil: false, antialias: false, premultipliedAlpha: true,
  preserveDrawingBuffer: false, powerPreference: "high-performance", failIfMajorPerformanceCaveat: false,
};

/** Tilt-shift only below the focus line (soft foreground grass, sharp sky); a trace above it. */
function oneSided<S extends { fragmentShader: string }>(shader: S, k: "h" | "v"): S {
  const f = shader.fragmentShader.replace(`${k} * abs( r - vUv.y )`, `${k} * ( max( r - vUv.y, 0.0 ) + 0.15 * max( vUv.y - r, 0.0 ) )`);
  if (f === shader.fragmentShader) console.warn("dala: tilt-shift patch missed");
  return { ...shader, fragmentShader: f };
}

/** Final grade: warm/cool tint, slight saturation, vignette (darker at night) and film grain. */
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uNight: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime, uNight; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c += mix(vec3(0.035, 0.03, 0.06), vec3(0.0, 0.012, 0.05), uNight) * (1.0 - l);
      c *= mix(vec3(1.03, 1.0, 0.95), vec3(0.96, 0.99, 1.06), uNight);
      c = mix(vec3(l), c, mix(1.04, 1.0, uNight));
      vec2 d = vUv - 0.5; float v = smoothstep(0.95, 0.3, length(d * vec2(1.0, 1.25)));
      c *= mix(mix(0.82, 0.62, uNight), 1.0, v);
      float n = fract(sin(dot(vUv * vec2(1234.5, 987.6) + fract(uTime) * 10.0, vec2(12.9898, 78.233))) * 43758.5453);
      c += (n - 0.5) * 0.03;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

/** Camera path of the intro: from looking up at the sky down to the yurt. Tall screens get their own end point. */
const CAM_FROM = new Vector3(-5, 2.6, 17);
const LOOK_FROM = new Vector3(-2, 9, 0);
const CAM_TO_WIDE = new Vector3(-3.8, 1.5, 13.4), LOOK_TO_WIDE = new Vector3(-1.9, 2.15, 0);
const CAM_TO_NARROW = new Vector3(0.8, 1.7, 11.5), LOOK_TO_NARROW = new Vector3(0.6, 1.9, 0);
const INTRO_S = 4.5;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * The 3D steppe of the home page, ported from the approved prototype (docs/superpowers/prototypes/2026-12-05-dala.html).
 * Throws `NoWebGLError` when WebGL 2 is missing.
 */
export function createScene(canvas: HTMLCanvasElement, opts: SceneOptions): SceneHandle {
  const { quality, reducedMotion } = opts;
  const weak = quality.blades === 40000;
  const gl = canvas.getContext("webgl2", CONTEXT_ATTRS);
  if (!gl) throw new NoWebGLError();

  const viewSize = () => [canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight];
  let [W, Hgt] = viewSize();

  /* ---------- renderer / composer ---------- */
  const renderer = new WebGLRenderer({ canvas, context: gl, antialias: false, powerPreference: "high-performance" });
  const PR = Math.min(window.devicePixelRatio || 1, quality.pixelRatioMax);
  renderer.setPixelRatio(PR);
  renderer.setSize(W, Hgt, false);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;

  const scene = new Scene();
  const camera = new PerspectiveCamera(W < Hgt ? 60 : 38, W / Hgt, 0.1, 1200);

  const rt = new WebGLRenderTarget(W * PR, Hgt * PR, { type: HalfFloatType, samples: quality.msaa });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(PR);
  composer.setSize(W, Hgt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(W, Hgt), 0.2, 0.6, 0.92);
  composer.addPass(bloom);
  const tiltH = new ShaderPass(oneSided(HorizontalTiltShiftShader, "h"));
  const tiltV = new ShaderPass(oneSided(VerticalTiltShiftShader, "v"));
  const setTilt = () => {
    tiltH.uniforms.h.value = 3.0 / (W * PR);
    tiltV.uniforms.v.value = 3.0 / (Hgt * PR);
    tiltH.uniforms.r.value = tiltV.uniforms.r.value = 0.4;
  };
  setTilt();
  composer.addPass(tiltH);
  composer.addPass(tiltV);
  const output = new OutputPass();
  composer.addPass(output);
  const grade = new ShaderPass(GRADE);
  composer.addPass(grade);

  /* ---------- world ---------- */
  let MOON_DIR = moonDir(W / Hgt);
  const fog = new Fog(DAY.fog.clone(), DAY.fogNear, DAY.fogFar);
  scene.fog = fog;
  const fogU: FogUniforms = { uFogColor: { value: fog.color }, uFogNear: { value: DAY.fogNear }, uFogFar: { value: DAY.fogFar } };

  scene.add(createGround());
  const yurt = createYurt();
  scene.add(yurt.group, yurt.ao);
  const grass = createGrass(quality.blades, yurt.doorWorld, fogU);
  scene.add(grass.mesh);
  const tulips = createTulips(weak ? 600 : 1500);
  scene.add(tulips.cups, tulips.stems);
  const river = createRiver(fogU);
  scene.add(river.mesh);
  const mountains = createMountains();
  for (const m of mountains) scene.add(m.mesh);
  const sky = createSky(PR, MOON_DIR);
  scene.add(sky.group, sky.eagle);
  const life = createLife(PR, sky.glowTex);
  scene.add(life.fireflies, life.holeGlow, ...life.smoke);

  /* ---------- lights ---------- */
  const hemi = new HemisphereLight(DAY.hemiSky, DAY.hemiGround, DAY.hemiI);
  scene.add(hemi);
  const dirL = new DirectionalLight(DAY.dir, DAY.dirI);
  dirL.castShadow = true;
  dirL.shadow.mapSize.set(weak ? 1024 : 2048, weak ? 1024 : 2048);
  Object.assign(dirL.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 100 });
  dirL.shadow.bias = -0.0004;
  dirL.shadow.normalBias = 0.03;
  scene.add(dirL);
  const doorLight = new PointLight("#ffa44f", 0, 10, 1.5);
  doorLight.position.set(yurt.doorWorld.x, 0.9, yurt.doorWorld.z);
  scene.add(doorLight);

  /* ---------- day <-> night ---------- */
  const P = lerpPalette(0);
  const tmpV = new Vector3();
  function applyNight(k: number) {
    lerpPalette(k, P);
    sky.skyU.uTop.value.copy(P.top); sky.skyU.uHorizon.value.copy(P.horizon); sky.skyU.uBottom.value.copy(P.bottom); sky.skyU.uGlow.value.copy(P.sunGlow); sky.skyU.uNight.value = k;
    fog.color.copy(P.fog); fog.near = P.fogNear; fog.far = P.fogFar; fogU.uFogNear.value = fog.near; fogU.uFogFar.value = fog.far;
    hemi.color.copy(P.hemiSky); hemi.groundColor.copy(P.hemiGround); hemi.intensity = P.hemiI;
    dirL.color.copy(P.dir); dirL.intensity = P.dirI;
    dirL.position.copy(tmpV.lerpVectors(SUN_DIR, MOON_DIR, k).normalize().multiplyScalar(50));
    const gu = grass.uniforms;
    gu.uBase.value.copy(P.grassBase); gu.uLush.value.copy(P.grassLush); gu.uDry.value.copy(P.grassDry); gu.uWave.value.copy(P.waveTint); gu.uNight.value = k;
    river.uniforms.uColor.value.copy(P.water); river.uniforms.uSky.value.copy(P.horizon); river.uniforms.uNight.value = k;
    for (const m of mountains) { const U = m.uniforms; U.uColor.value.copy(P[m.key]); U.uSnow.value.copy(P.snow); U.uHaze.value.copy(P.haze); U.uNight.value = k; }
    for (const m of sky.cloudMats) { m.color.copy(P.cloudLit); m.opacity = P.cloudO; }
    sky.starU.uNight.value = k; life.flyU.uNight.value = k; sky.moonMat.opacity = k; sky.haloMat.opacity = 0.32 * k; sky.eagleMat.opacity = 0.85 * (1 - k);
    for (const s of life.smoke) s.material.color.copy(P.smoke);
    tulips.mat.emissive.setScalar(0.1 * k);
    doorLight.intensity = k * k * 7; yurt.holeMat.emissiveIntensity = k * 1.8; life.holeGlow.material.opacity = k * 0.45;
    bloom.strength = P.bloomS; bloom.threshold = P.bloomT; renderer.toneMappingExposure = P.exposure; grade.uniforms.uNight.value = k;
  }

  /* ---------- camera ---------- */
  let camTo = CAM_TO_WIDE, lookTo = LOOK_TO_WIDE;
  const aimCamera = () => {
    const narrow = W / Hgt < 0.9;
    camTo = narrow ? CAM_TO_NARROW : CAM_TO_WIDE;
    lookTo = narrow ? LOOK_TO_NARROW : LOOK_TO_WIDE;
  };
  aimCamera();
  const camPos = new Vector3(), look = new Vector3(), mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  const onPointer = (e: PointerEvent) => {
    mouse.x = e.clientX / window.innerWidth - 0.5;
    mouse.y = e.clientY / window.innerHeight - 0.5;
  };
  window.addEventListener("pointermove", onPointer);

  /* ---------- quality governor ---------- */
  const governor = new FpsGovernor((level) => {
    canvas.dataset.dalaLevel = String(level);
    if (level === 1) {
      renderer.shadowMap.enabled = false;
      dirL.castShadow = false;
      scene.traverse((o) => { for (const m of materialsOf(o as Mesh)) m.needsUpdate = true; });
    } else if (level === 2) {
      grass.mesh.count = Math.floor(grass.mesh.count / 2);
    } else {
      opts.onFallback?.();
    }
  });

  /* ---------- loop ---------- */
  const clock = new Clock();
  let nightTarget = opts.night ? 1 : 0, nightK = nightTarget;
  let entered = opts.skipIntro, enterT = opts.skipIntro ? 1 : 0;
  let raf = 0, running = false, paused = false, disposed = false, time = 0;

  function frame() {
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    if (!reducedMotion) time += dt;
    if (entered) enterT = reducedMotion ? 1 : Math.min(1, enterT + dt / INTRO_S);
    nightK = reducedMotion ? nightTarget : nightK + (nightTarget - nightK) * Math.min(1, dt * 1.0);
    applyNight(nightK);
    const e = ease(enterT);
    camPos.lerpVectors(CAM_FROM, camTo, e);
    look.lerpVectors(LOOK_FROM, lookTo, e);
    if (!reducedMotion) {
      mouse.sx += (mouse.x - mouse.sx) * 0.035; mouse.sy += (mouse.y - mouse.sy) * 0.035;
      camPos.x += Math.sin(time * 0.06) * 0.35 + mouse.sx * 0.7;
      camPos.y += -mouse.sy * 0.22 + Math.sin(time * 0.11) * 0.04;
    }
    sky.update(time, dt, !reducedMotion);
    camera.position.copy(camPos);
    camera.lookAt(look);
    sky.group.position.copy(camera.position);
    life.update(time, nightK, !reducedMotion);
    grass.uniforms.uTime.value = river.uniforms.uTime.value = sky.starU.uTime.value = life.flyU.uTime.value = grade.uniforms.uTime.value = time;
    composer.render();

    const settled = Math.abs(nightTarget - nightK) < 0.001 && (!entered || enterT >= 1);
    // Ready = camera at the yurt and the day/night fade finished (Task 5's poster script waits for it).
    if (settled && enterT >= 1) canvas.dataset.dalaReady = "1";
    else delete canvas.dataset.dalaReady;
    if (reducedMotion && settled) { running = false; return; }
    if (!reducedMotion) governor.tick(rawDt);
    if (disposed || paused) { running = false; return; }
    raf = requestAnimationFrame(frame);
  }

  function wake() {
    if (running || paused || disposed) return;
    running = true;
    clock.getDelta();
    governor.reset();
    raf = requestAnimationFrame(frame);
  }

  /* ---------- resize ---------- */
  function resize() {
    const [w, h] = viewSize();
    if (w === W && h === Hgt) return;
    W = w; Hgt = h;
    camera.aspect = W / Hgt;
    camera.fov = W < Hgt ? 60 : 38;
    camera.updateProjectionMatrix();
    renderer.setSize(W, Hgt, false);
    composer.setSize(W, Hgt);
    setTilt();
    aimCamera();
    MOON_DIR = moonDir(W / Hgt);
    sky.setMoonDir(MOON_DIR);
    running = false;
    cancelAnimationFrame(raf);
    wake();
  }
  const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
  if (ro) ro.observe(canvas);
  else window.addEventListener("resize", resize);

  applyNight(nightK);
  wake();

  return {
    setNight(n) {
      nightTarget = n ? 1 : 0;
      wake();
    },
    playIntro() {
      if (entered) return;
      entered = true;
      wake();
    },
    pause() {
      paused = true;
      running = false;
      cancelAnimationFrame(raf);
    },
    resume() {
      paused = false;
      wake();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onPointer);
      ro?.disconnect();
      window.removeEventListener("resize", resize);
      const textures = new Set<Texture>();
      scene.traverse((o) => {
        (o as Mesh).geometry?.dispose();
        for (const m of materialsOf(o as Mesh)) {
          for (const v of Object.values(m)) if ((v as Texture | null)?.isTexture) textures.add(v as Texture);
          m.dispose();
        }
      });
      for (const t of textures) t.dispose();
      dirL.dispose();
      doorLight.dispose();
      bloom.dispose();
      tiltH.dispose();
      tiltV.dispose();
      output.dispose();
      grade.dispose();
      composer.dispose();
      renderer.dispose();
      // Free the GPU context now instead of at GC (weak devices cap live contexts). It fires "webglcontextlost":
      // safe because DalaCanvas removes its listener before calling dispose(), so unmount never falls back.
      // Only once the canvas has left the page (a real unmount: React detaches it before effect cleanups):
      // React Strict Mode (dev, the poster script) remounts on the same canvas, which must keep a live context.
      if (!canvas.isConnected) renderer.forceContextLoss();
      delete canvas.dataset.dalaReady;
    },
  };
}

function materialsOf(o: Mesh): Material[] {
  const m = o.material as Material | Material[] | undefined;
  return m ? (Array.isArray(m) ? m : [m]) : [];
}
