import {
  BoxGeometry, CircleGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, MathUtils, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, TorusGeometry, Vector2, Vector3,
} from "three";
import { fbm1, makeCanvas, tex } from "./kit";

/** Yurt radius, wall height and roof height. */
export const R = 2.2, H = 1.45, ROOF = 1.2;
export const YURT_ROT = -0.45;

/** The ram's-horn motif (қошқар мүйіз), drawn around the origin. */
function motif(g: CanvasRenderingContext2D) {
  g.beginPath();
  g.moveTo(0, 24); g.lineTo(0, 2);
  g.moveTo(0, 2); g.bezierCurveTo(0, -22, -26, -26, -28, -10); g.bezierCurveTo(-30, 4, -14, 8, -10, -2);
  g.moveTo(0, 2); g.bezierCurveTo(0, -22, 26, -26, 28, -10); g.bezierCurveTo(30, 4, 14, 8, 10, -2);
}

function ornamentCanvas(bg: string, fg: string, w: number, h: number, tiles: number) {
  const [c, g] = makeCanvas(w, h);
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.fillRect(0, h * 0.06, w, h * 0.05); g.fillRect(0, h * 0.89, w, h * 0.05);
  g.strokeStyle = fg; g.lineCap = "round"; g.lineJoin = "round";
  const tw = w / tiles;
  for (let i = 0; i < tiles; i++) {
    g.save(); g.translate(i * tw + tw / 2, h * 0.52);
    const s = Math.min(tw / 64, h / 64) * 0.82;
    g.scale(s, s); motif(g); g.lineWidth = 5; g.stroke(); g.restore();
  }
  return c;
}

function feltCanvas(base: string) {
  const [c, g] = makeCanvas(512);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  const img = g.getImageData(0, 0, 512, 512), d = img.data;
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const i = (y * 512 + x) * 4, n = (Math.random() - 0.5) * 14 + (fbm1(x * 0.02 + y * 0.013, 3) - 0.5) * 22 + (fbm1(y * 0.05 + 40, 2) - 0.5) * 10;
    d[i] += n; d[i + 1] += n; d[i + 2] += n * 0.9;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function doorCanvas() {
  const [c, g] = makeCanvas(256, 360);
  g.fillStyle = "#9c2f1c"; g.fillRect(0, 0, 256, 360);
  g.strokeStyle = "#e9b04a"; g.lineWidth = 7; g.strokeRect(14, 14, 228, 332);
  g.lineWidth = 3; g.strokeRect(32, 32, 192, 142); g.strokeRect(32, 186, 192, 142);
  for (const cy of [103, 257]) { g.save(); g.translate(128, cy); g.scale(1.85, 1.85); g.lineWidth = 3; g.lineCap = "round"; motif(g); g.stroke(); g.restore(); }
  return c;
}

export type Yurt = {
  group: Group;
  /** Soft contact shadow on the ground under the yurt. */
  ao: Mesh;
  /** Shanyrak opening; glows warm at night. */
  holeMat: MeshStandardMaterial;
  /** A point on the ground just outside the door, in world space. */
  doorWorld: Vector3;
};

/** Felt walls, ornament band, rope ties, lattice roof, shanyrak and a carved red door. */
export function createYurt(): Yurt {
  const yurt = new Group();
  const feltTex = tex(feltCanvas("#efe6d2"), true); feltTex.repeat.set(4, 1);
  const felt = new MeshStandardMaterial({ map: feltTex, roughness: 1 });
  const roofCanvas = feltCanvas("#e9dec7");
  { const g = roofCanvas.getContext("2d")!; g.fillStyle = "rgba(110,58,32,.9)"; for (const x of [120, 376]) g.fillRect(x, 0, 7, 512); }
  const roofTex = tex(roofCanvas, true); roofTex.repeat.set(6, 1);
  const wood = new MeshStandardMaterial({ color: "#7a4b23", roughness: 0.75 });
  const rope = new MeshStandardMaterial({ color: "#6e3a20", roughness: 1 });

  const wall = new Mesh(new CylinderGeometry(R, R * 1.015, H, 96, 1, true), felt); wall.position.y = H / 2; yurt.add(wall);
  const band = new Mesh(new CylinderGeometry(R + 0.01, R + 0.01, 0.26, 96, 1, true),
    new MeshStandardMaterial({ map: tex(ornamentCanvas("#a3301f", "#f2e2be", 2048, 96, 24), true), roughness: 0.9 }));
  band.position.y = H - 0.19; yurt.add(band);
  const skirt = new Mesh(new CylinderGeometry(R * 1.015 + 0.01, R * 1.025 + 0.01, 0.1, 96, 1, true), rope); skirt.position.y = 0.05; yurt.add(skirt);
  for (const y of [0.5, 0.88]) { const t = new Mesh(new TorusGeometry(R + 0.014, 0.014, 6, 160), rope); t.rotation.x = Math.PI / 2; t.position.y = y; yurt.add(t); }
  const pts: Vector2[] = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18; pts.push(new Vector2(MathUtils.lerp(R + 0.14, 0.5, t), H - 0.04 + ROOF * (1 - Math.pow(1 - t, 1.4)))); }
  const roof = new Mesh(new LatheGeometry(pts, 96), new MeshStandardMaterial({ map: roofTex, roughness: 1, side: DoubleSide })); yurt.add(roof);
  const eave = new Mesh(new TorusGeometry(R + 0.14, 0.028, 6, 160), new MeshStandardMaterial({ color: "#a3301f", roughness: 0.9 })); eave.rotation.x = Math.PI / 2; eave.position.y = H - 0.04; yurt.add(eave);
  const ring = new Mesh(new TorusGeometry(0.5, 0.06, 12, 48), wood); ring.rotation.x = Math.PI / 2; ring.position.y = H + ROOF - 0.04; yurt.add(ring);
  for (const r of [0, Math.PI / 2]) { const arc = new Mesh(new TorusGeometry(0.5, 0.028, 8, 32, Math.PI), wood); arc.rotation.y = r; arc.scale.y = 0.42; arc.position.y = H + ROOF - 0.04; yurt.add(arc); }
  const holeMat = new MeshStandardMaterial({ color: "#2e1d12", emissive: "#ff9a4a", emissiveIntensity: 0, roughness: 1 });
  const hole = new Mesh(new CircleGeometry(0.46, 32), holeMat); hole.rotation.x = -Math.PI / 2; hole.position.y = H + ROOF - 0.06; yurt.add(hole);
  const frame = new Mesh(new BoxGeometry(1.0, 1.28, 0.05), wood); frame.position.set(0, 0.64, R - 0.005); yurt.add(frame);
  const door = new Mesh(new BoxGeometry(0.84, 1.14, 0.07), new MeshStandardMaterial({ map: tex(doorCanvas()), roughness: 0.65 })); door.position.set(0, 0.6, R + 0.025); yurt.add(door);
  const step = new Mesh(new BoxGeometry(1.1, 0.08, 0.4), wood); step.position.set(0, 0.03, R + 0.22); yurt.add(step);

  yurt.traverse((o) => { if ((o as Mesh).isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  yurt.rotation.y = YURT_ROT;
  const doorWorld = new Vector3(0, 0, R + 0.7).applyAxisAngle(new Vector3(0, 1, 0), YURT_ROT);

  const [c, g] = makeCanvas(256);
  const r = g.createRadialGradient(128, 128, 60, 128, 128, 128); r.addColorStop(0, "rgba(0,0,0,.65)"); r.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  const ao = new Mesh(new PlaneGeometry(7.2, 7.2), new MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false }));
  ao.rotation.x = -Math.PI / 2; ao.position.y = 0.015;

  return { group: yurt, ao, holeMat, doorWorld };
}
