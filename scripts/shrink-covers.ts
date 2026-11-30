/**
 * Re-encodes public/covers/*.jpg to 600×900, at most 110 KB each.
 * The first run copies each original to the originals folder (default suretter-original/covers,
 * ignored by git and Vercel); every run reads from that original, never from a shrunk file.
 *   npm run covers:shrink [-- --originals <dir>]
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { isMain } from "./lib/is-main";

export const COVER_W = 600;
export const COVER_H = 900;
export const COVER_MAX_BYTES = 112_640;

export async function shrinkCover(original: string, quality = 80): Promise<Buffer> {
  for (let q = quality; ; q -= 5) {
    const out = await sharp(original)
      .resize(COVER_W, COVER_H, { fit: "cover" })
      .jpeg({ quality: q, mozjpeg: true })
      .toBuffer();
    if (out.length <= COVER_MAX_BYTES || q <= 60) return out;
  }
}

async function main() {
  const i = process.argv.indexOf("--originals");
  const originals = path.resolve(i > 0 ? process.argv[i + 1] : "suretter-original/covers");
  const covers = path.resolve("public/covers");
  mkdirSync(originals, { recursive: true });
  for (const name of readdirSync(covers).filter((f) => f.endsWith(".jpg"))) {
    const orig = path.join(originals, name);
    if (!existsSync(orig)) copyFileSync(path.join(covers, name), orig);
    const out = await shrinkCover(orig);
    writeFileSync(path.join(covers, name), out);
    console.log(`${name}\t${Math.round(out.length / 1024)} KB`);
  }
}

if (isMain(import.meta.url)) await main();
