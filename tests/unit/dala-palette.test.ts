import { describe, expect, it } from "vitest";
import { DAY, NIGHT, lerpPalette } from "@/components/dala/palette";

describe("lerpPalette", () => {
  it("k=0 is the day palette", () => {
    expect(lerpPalette(0).fog.getHexString()).toBe("cddfe8");
    expect(lerpPalette(0).fogNear).toBe(45);
  });

  it("k=1 is the night palette", () => {
    expect(lerpPalette(1).fog.getHexString()).toBe("0f1a3c");
    expect(lerpPalette(1).fogFar).toBe(170);
  });

  it("k=0.5 lies between day and night on every channel", () => {
    const mid = lerpPalette(0.5).fog;
    const [d, n] = [lerpPalette(0).fog, lerpPalette(1).fog];
    for (const ch of ["r", "g", "b"] as const) {
      expect(mid[ch]).toBeLessThan(Math.max(d[ch], n[ch]));
      expect(mid[ch]).toBeGreaterThan(Math.min(d[ch], n[ch]));
    }
  });

  it("holds every key of the day and night palettes", () => {
    expect(Object.keys(lerpPalette(0.3)).sort()).toEqual(Object.keys(DAY).sort());
    expect(Object.keys(NIGHT).sort()).toEqual(Object.keys(DAY).sort());
  });

  it("writes into `out` without touching the source palettes", () => {
    const out = lerpPalette(0);
    const same = lerpPalette(1, out);
    expect(same).toBe(out);
    expect(DAY.fog.getHexString()).toBe("cddfe8");
  });
});
