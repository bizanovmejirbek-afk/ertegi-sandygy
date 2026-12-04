import { BufferAttribute, Color, Mesh, MeshStandardMaterial, PlaneGeometry } from "three";
import { fbm1, smooth } from "./kit";

/** The river's centre line. */
export const riverX = (z: number) => 8 + 3.5 * Math.sin(z * 0.07) + 1.5 * Math.sin(z * 0.023 + 1.3);

export function baseHeight(x: number, z: number) {
  let h = 0.9 * Math.sin(x * 0.06 + 0.5) * Math.cos(z * 0.05) + 0.45 * Math.sin(x * 0.13 + z * 0.09) + 0.25 * Math.cos(x * 0.21 - z * 0.17);
  h *= smooth(3.5, 12, Math.hypot(x, z));
  h += Math.max(0, -z - 30) * 0.02 * (0.6 + 0.4 * Math.sin(x * 0.05));
  return h;
}

/** Ground height with the river bed cut in. */
export function height(x: number, z: number) {
  const d = x - riverX(z);
  return baseHeight(x, z) - 0.6 * Math.exp(-(d * d) / 3);
}

/** The steppe ground: rolling hills, green and dry patches, sand by the river, darker under the yurt. */
export function createGround(): Mesh {
  const geo = new PlaneGeometry(260, 260, 260, 260);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -90);
  const p = geo.attributes.position, col = new Float32Array(p.count * 3);
  const g1 = new Color("#2c4719"), g2 = new Color("#55702f"), dry = new Color("#9d9058"), sand = new Color("#a79770"), t = new Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, height(x, z));
    t.lerpColors(g1, g2, fbm1(x * 0.07 + z * 0.03 + 3.1, 3));
    t.lerp(dry, smooth(0.55, 0.75, fbm1(x * 0.04 - z * 0.05 + 9.7, 3)) * 0.6);
    const d = Math.abs(x - riverX(z));
    if (d < 2.2) t.lerp(sand, smooth(2.2, 1.2, d));
    const r = Math.hypot(x, z);
    t.multiplyScalar(0.55 + 0.45 * smooth(2.0, 4.2, r));
    col.set([t.r, t.g, t.b], i * 3);
  }
  geo.setAttribute("color", new BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const ground = new Mesh(geo, new MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  ground.receiveShadow = true;
  return ground;
}
