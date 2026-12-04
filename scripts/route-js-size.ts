/**
 * Prints first-load JS per route (gzip KB) as JSON, read from the last `next build`
 * (.next/diagnostics/route-bundle-stats.json). Usage: npx tsx scripts/route-js-size.ts > after.json
 * Also lists, per route, the chunks that contain "three" (WebGL renderer marker), so a route
 * that pulls three.js in by accident is easy to spot.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

type Stat = { route: string; firstLoadChunkPaths: string[] };

const root = join(process.cwd(), ".next");
const stats: Stat[] = JSON.parse(readFileSync(join(root, "diagnostics", "route-bundle-stats.json"), "utf8"));
const cache = new Map<string, { gz: number; three: boolean }>();

function chunk(path: string) {
  const rel = path.split("\\").join("/").replace(/^\.next\//, "");
  let c = cache.get(rel);
  if (!c) {
    const buf = readFileSync(join(root, rel));
    c = { gz: gzipSync(buf).length, three: buf.includes("WebGLRenderer") };
    cache.set(rel, c);
  }
  return c;
}

const out: Record<string, { gzipKB: number; chunks: number; hasThree: boolean }> = {};
for (const s of [...stats].sort((a, b) => a.route.localeCompare(b.route))) {
  const cs = s.firstLoadChunkPaths.map(chunk);
  out[s.route] = {
    gzipKB: Math.round((cs.reduce((n, c) => n + c.gz, 0) / 1024) * 10) / 10,
    chunks: cs.length,
    hasThree: cs.some((c) => c.three),
  };
}
console.log(JSON.stringify(out, null, 2));
