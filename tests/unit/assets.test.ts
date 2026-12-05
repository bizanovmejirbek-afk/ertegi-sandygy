import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const COVERS = path.join(process.cwd(), "public", "covers");
const covers = readdirSync(COVERS).filter((f) => f.endsWith(".jpg"));

describe("covers", () => {
  it("every cover is 600×900 and at most 110 KB", async () => {
    expect(covers.length).toBeGreaterThan(0);
    for (const f of covers) {
      const file = path.join(COVERS, f);
      const meta = await sharp(file).metadata();
      expect({ f, w: meta.width, h: meta.height }).toEqual({ f, w: 600, h: 900 });
      expect({ f, size: statSync(file).size <= 112_640 }).toEqual({ f, size: true });
    }
  });

  it("all covers together are at most 2 MB", () => {
    const total = covers.reduce((s, f) => s + statSync(path.join(COVERS, f)).size, 0);
    expect(total).toBeLessThanOrEqual(2_097_152);
  });
});

describe("map picture", () => {
  it("public/alem/karta.jpg is 3:2 and at most 400 KB", async () => {
    const file = path.join(process.cwd(), "public", "alem", "karta.jpg");
    const meta = await sharp(file).metadata();
    expect(Math.abs(meta.width! / meta.height! - 1.5)).toBeLessThanOrEqual(0.01);
    expect(statSync(file).size).toBeLessThanOrEqual(409_600);
  });
});

describe("3D scene posters", () => {
  it.each(["kunduz.jpg", "tun.jpg"])("public/dala/%s is 1600 px wide and at most 250 KB", async (f) => {
    const file = path.join(process.cwd(), "public", "dala", f);
    const meta = await sharp(file).metadata();
    expect(meta.width).toBe(1600);
    expect(meta.format).toBe("jpeg");
    expect(statSync(file).size).toBeLessThanOrEqual(256_000);
  });
});
