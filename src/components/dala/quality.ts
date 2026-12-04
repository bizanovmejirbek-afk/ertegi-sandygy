/** How much scene a device gets. Weak = narrow screen or at most 4 cores (as in the prototype). */
export type Quality = { blades: 40000 | 140000; pixelRatioMax: 1 | 1.5; msaa: 0 | 4 };

/** The prototype's `(max-width: 700px)` breakpoint. */
const NARROW_MAX = 700;

export function pickQuality(env: { width: number; height: number; cores: number }): Quality {
  const weak = env.width <= NARROW_MAX || env.cores <= 4;
  return weak ? { blades: 40000, pixelRatioMax: 1, msaa: 0 } : { blades: 140000, pixelRatioMax: 1.5, msaa: 4 };
}

/** Below this average frame rate over one window the scene steps down. */
const MIN_FPS = 24;
const WINDOW_S = 3;
/** A single frame longer than this is a stall (tab switch, shader compile), not a slow device. */
const STALL_S = 1;

/**
 * Watches the frame rate. Each 3 s window whose average stays under 24 fps steps down once:
 * 1 = shadows off, 2 = blades halved, 3 = static poster. Never steps past 3.
 */
export class FpsGovernor {
  private time = 0;
  private frames = 0;
  private level = 0;

  constructor(private readonly onStep: (level: 1 | 2 | 3) => void) {}

  tick(dtSeconds: number): void {
    if (this.level >= 3) return;
    if (dtSeconds > STALL_S) {
      this.reset();
      return;
    }
    this.time += dtSeconds;
    this.frames++;
    if (this.time < WINDOW_S - 1e-6) return;
    const slow = this.frames / this.time < MIN_FPS;
    this.reset();
    if (slow) {
      this.level++;
      this.onStep(this.level as 1 | 2 | 3);
    }
  }

  /** Start a fresh window, e.g. after the loop was paused. */
  reset(): void {
    this.time = 0;
    this.frames = 0;
  }
}
