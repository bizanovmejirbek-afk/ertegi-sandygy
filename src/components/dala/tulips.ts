import {
  Color, CylinderGeometry, DoubleSide, InstancedMesh, LatheGeometry, Matrix4, MeshStandardMaterial, Quaternion,
  Vector2, Vector3,
} from "three";
import { height, riverX } from "./terrain";
import { R } from "./yurt";

export type Tulips = { cups: InstancedMesh; stems: InstancedMesh; mat: MeshStandardMaterial };

/** Red and yellow tulips in clumps, none in the nearest strip of ground (z > 8.8). At night they glow faintly in their own colour. */
export function createTulips(count: number): Tulips {
  const cupPts = [[0.0, 0], [0.03, 0.014], [0.047, 0.045], [0.049, 0.08], [0.04, 0.112], [0.034, 0.106]].map(([r, y]) => new Vector2(r, y));
  const cup = new LatheGeometry(cupPts, 6);
  {
    // three petal tips: lift every other lathe column
    const p = cup.attributes.position, np = cupPts.length;
    for (let i = 0; i <= 6; i += 2) for (const j of [np - 2, np - 1]) p.setY(i * np + j, p.getY(i * np + j) + 0.03);
    cup.computeVertexNormals();
  }
  cup.translate(0, 0.36, 0);
  const stem = new CylinderGeometry(0.0035, 0.0055, 0.36, 4); stem.translate(0, 0.18, 0);
  const mat = new MeshStandardMaterial({ roughness: 0.5, side: DoubleSide, emissive: "#000000" });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("vec3 totalEmissiveRadiance = emissive;", "vec3 totalEmissiveRadiance = emissive * vColor;");
  };
  const cups = new InstancedMesh(cup, mat, count);
  const stems = new InstancedMesh(stem, new MeshStandardMaterial({ color: "#3f6a22", roughness: 0.9 }), count);
  const centers = Array.from({ length: 18 }, () => { const z = 8 - Math.random() * 46; return [-2.4 + (Math.random() * 2 - 1) * (7 + (10 - z) * 0.8), z]; });
  const pal = [new Color("#d42a1c"), new Color("#d42a1c"), new Color("#e0452a"), new Color("#b81f33"), new Color("#d42a1c"), new Color("#ecae3a")];
  const m = new Matrix4(), q = new Quaternion(), sc = new Vector3(), p = new Vector3(), ax = new Vector3();
  let i = 0;
  while (i < count) {
    const [cx, cz] = centers[i % centers.length];
    const x = cx + (Math.random() + Math.random() - 1) * 2.6, z = cz + (Math.random() + Math.random() - 1) * 2.6;
    if (z > 8.8 || Math.hypot(x, z) < R + 0.7 || Math.abs(x - riverX(z)) < 1.7) continue;
    ax.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(); q.setFromAxisAngle(ax, (Math.random() - 0.5) * 0.25);
    sc.setScalar(0.85 + Math.random() * 0.4); p.set(x, height(x, z) - 0.02, z); m.compose(p, q, sc);
    cups.setMatrixAt(i, m); stems.setMatrixAt(i, m); cups.setColorAt(i, pal[(Math.random() * pal.length) | 0]); i++;
  }
  return { cups, stems, mat };
}
