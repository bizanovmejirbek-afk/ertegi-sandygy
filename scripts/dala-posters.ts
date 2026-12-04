/**
 * Renders the 3D steppe's fallback posters: public/dala/kunduz.jpg (day) and tun.jpg (night).
 * Opens `/?poster=day|night` (scene only, forced theme, camera at the yurt), waits for the canvas's
 * `data-dala-ready`, screenshots the canvas, writes a 1600 px wide JPEG (q80, at most 250 KB).
 *
 *   npm run dev            # in one terminal
 *   npm run dala:posters   # in another  [-- --url http://localhost:3000] [-- --headed]
 *
 * Needs a real GPU: in a software-rendered headless browser the scene's frame-rate governor gives up
 * and shows the old poster instead (the script then stops with an error rather than save it).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const POSTER_W = 1600;
const POSTER_MAX_BYTES = 256_000;
const POSTERS = [
  { theme: "day", file: "kunduz.jpg" },
  { theme: "night", file: "tun.jpg" },
] as const;

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function toJpeg(png: Buffer, quality = 80): Promise<Buffer> {
  for (let q = quality; ; q -= 5) {
    const out = await sharp(png).resize({ width: POSTER_W }).jpeg({ quality: q, mozjpeg: true }).toBuffer();
    if (out.length <= POSTER_MAX_BYTES || q <= 60) return out;
  }
}

async function main() {
  const base = arg("--url") ?? "http://localhost:3000";
  const outDir = path.resolve("public/dala");
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({
    headless: !process.argv.includes("--headed"),
    // A GPU-backed context, so the scene keeps its full quality instead of falling back.
    args: process.platform === "win32" ? ["--use-angle=d3d11", "--ignore-gpu-blocklist"] : ["--ignore-gpu-blocklist"],
  });
  try {
    for (const { theme, file } of POSTERS) {
      const context = await browser.newContext({
        viewport: { width: POSTER_W, height: 1000 },
        deviceScaleFactor: 1,
        reducedMotion: "no-preference",
      });
      const page = await context.newPage();
      await page.goto(`${base}/?poster=${theme}`);
      // The site-wide paper grain lies over the scene on the page; keep it out of the picture.
      await page.addStyleTag({ content: "body::after{display:none!important}" });
      const canvas = page.locator("canvas[aria-hidden]");
      await canvas.and(page.locator("[data-dala-ready='1']")).waitFor({ timeout: 90_000 });
      await page.waitForTimeout(1500);
      const state = await canvas.evaluate((c: HTMLCanvasElement) => ({
        ready: c.dataset.dalaReady,
        level: c.dataset.dalaLevel ?? "0",
        theme: document.documentElement.dataset.theme,
        w: c.clientWidth,
        h: c.clientHeight,
      }));
      if (state.ready !== "1" || state.theme !== theme) throw new Error(`${file}: scene not ready (${JSON.stringify(state)})`);
      const jpeg = await toJpeg(await canvas.screenshot({ type: "png" }));
      writeFileSync(path.join(outDir, file), jpeg);
      console.log(`${file}: ${state.w}×${state.h}, quality level ${state.level}, ${(jpeg.length / 1024).toFixed(0)} KB`);
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
