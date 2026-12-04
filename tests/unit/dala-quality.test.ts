import { describe, expect, it, vi } from "vitest";
import { FpsGovernor, pickQuality } from "@/components/dala/quality";

describe("pickQuality", () => {
  it("a narrow phone gets the light scene", () => {
    expect(pickQuality({ width: 375, height: 812, cores: 8 }).blades).toBe(40000);
  });

  it("a wide screen with 4 cores gets the light scene", () => {
    expect(pickQuality({ width: 1440, height: 900, cores: 4 })).toEqual({ blades: 40000, pixelRatioMax: 1, msaa: 0 });
  });

  it("a wide screen with 8 cores gets the full scene", () => {
    expect(pickQuality({ width: 1440, height: 900, cores: 8 })).toEqual({ blades: 140000, pixelRatioMax: 1.5, msaa: 4 });
  });
});

/** Feed `seconds` of frames at `fps`. */
function run(g: FpsGovernor, fps: number, seconds: number) {
  for (let i = 0; i < Math.round(fps * seconds); i++) g.tick(1 / fps);
}

describe("FpsGovernor", () => {
  it("steps down once per slow 3 s window: shadows, blades, poster", () => {
    const onStep = vi.fn();
    const g = new FpsGovernor(onStep);
    run(g, 20, 3);
    expect(onStep.mock.calls).toEqual([[1]]);
    run(g, 20, 3);
    expect(onStep.mock.calls).toEqual([[1], [2]]);
    run(g, 20, 3);
    expect(onStep.mock.calls).toEqual([[1], [2], [3]]);
    run(g, 20, 6);
    expect(onStep).toHaveBeenCalledTimes(3);
  });

  it("does not step at 60 fps", () => {
    const onStep = vi.fn();
    const g = new FpsGovernor(onStep);
    run(g, 60, 3);
    expect(onStep).not.toHaveBeenCalled();
  });

  it("does not step before a full window has passed", () => {
    const onStep = vi.fn();
    const g = new FpsGovernor(onStep);
    run(g, 20, 2.5);
    expect(onStep).not.toHaveBeenCalled();
  });

  it("a stall (tab switch, shader compile) is not counted as slow frames", () => {
    const onStep = vi.fn();
    const g = new FpsGovernor(onStep);
    run(g, 60, 1.5);
    g.tick(4);
    run(g, 60, 1.5);
    expect(onStep).not.toHaveBeenCalled();
  });

  it("reset() starts a fresh window", () => {
    const onStep = vi.fn();
    const g = new FpsGovernor(onStep);
    run(g, 20, 2);
    g.reset();
    run(g, 60, 3);
    expect(onStep).not.toHaveBeenCalled();
  });
});
