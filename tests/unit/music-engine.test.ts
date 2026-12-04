import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MusicEngine } from "@/lib/music/engine";

type Param = { value: number; setTargetAtTime: ReturnType<typeof vi.fn> } & Record<string, unknown>;
function param(v = 0): Param {
  return {
    value: v,
    setTargetAtTime: vi.fn(),
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    cancelScheduledValues: vi.fn(),
  };
}
function node(extra: Record<string, unknown> = {}) {
  const n: Record<string, unknown> = {
    connect: vi.fn((to: unknown) => to),
    disconnect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
    ...extra,
  };
  return n;
}

function makeCtx() {
  const sources: Array<Record<string, unknown>> = [];
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    state: "suspended" as string,
    destination: node(),
    resume: vi.fn(async () => {
      ctx.state = "running";
    }),
    suspend: vi.fn(async () => {
      ctx.state = "suspended";
    }),
    decodeAudioData: vi.fn(async () => ({ duration: 60 })),
    createGain: vi.fn(() => node({ gain: param(1) })),
    createBiquadFilter: vi.fn(() => node({ frequency: param(1000), Q: param(1), type: "lowpass" })),
    createConvolver: vi.fn(() => node({ buffer: null })),
    createOscillator: vi.fn(() => node({ frequency: param(440), type: "sine" })),
    createStereoPanner: vi.fn(() => node({ pan: param(0) })),
    createBuffer: vi.fn((ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
      numberOfChannels: ch,
    })),
    createBufferSource: vi.fn(() => {
      const s = node({ buffer: null, loop: false });
      sources.push(s);
      return s;
    }),
  };
  return { ctx, sources };
}

function setup(fetchFile?: (url: string) => Promise<ArrayBuffer>) {
  const { ctx, sources } = makeCtx();
  const ctxFactory = vi.fn(() => ctx as unknown as AudioContext);
  const fetch = vi.fn(fetchFile ?? (async () => new ArrayBuffer(8)));
  const engine = new MusicEngine({ ctxFactory, fetchFile: fetch });
  return { engine, ctx, ctxFactory, fetch, sources };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("MusicEngine", () => {
  it("does nothing on construction", () => {
    const { ctxFactory, fetch, engine } = setup();
    expect(ctxFactory).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(engine.source).toBe("none");
  });

  it("creates the context and fetches the file once, even after toggling again", async () => {
    const { engine, ctxFactory, fetch } = setup();
    await engine.setOn(true);
    expect(ctxFactory).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith("/muzyka/kuy.mp3");
    await engine.setOn(false);
    await engine.setOn(true);
    expect(ctxFactory).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("plays the generated music while the file loads, then loops the file", async () => {
    let resolve!: (b: ArrayBuffer) => void;
    const { engine, sources } = setup(() => new Promise<ArrayBuffer>((r) => (resolve = r)));
    const p = engine.setOn(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(engine.source).toBe("generated");
    expect(engine.melody!.gain.setTargetAtTime).not.toHaveBeenCalledWith(0, expect.anything(), expect.anything());
    resolve(new ArrayBuffer(8));
    await p;
    expect(engine.source).toBe("file");
    expect(sources.some((s) => s.loop === true && s.buffer && (s.buffer as { duration?: number }).duration === 60)).toBe(true);
    expect(engine.melody!.gain.setTargetAtTime).toHaveBeenCalledWith(0, expect.anything(), expect.anything());
  });

  it("keeps the generated music when the file fails, with no unhandled rejection, and can toggle again", async () => {
    const seen = vi.fn();
    process.on("unhandledRejection", seen);
    const { engine, fetch } = setup(async () => {
      throw new Error("404");
    });
    await engine.setOn(true);
    await vi.advanceTimersByTimeAsync(10);
    expect(engine.source).toBe("generated");
    await engine.setOn(false);
    await expect(engine.setOn(true)).resolves.toBeUndefined();
    expect(engine.source).toBe("generated");
    expect(fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(10);
    process.off("unhandledRejection", seen);
    expect(seen).not.toHaveBeenCalled();
  });

  it("darkens the file and deepens the reverb at night, and restores by day", async () => {
    const { engine } = setup();
    await engine.setOn(true);
    engine.setNight(true);
    const lp = vi.mocked(engine.fileLowpass!.frequency.setTargetAtTime);
    const send = vi.mocked(engine.reverbSend!.gain.setTargetAtTime);
    const lpNight = lp.mock.calls.at(-1)![0] as number;
    const sendNight = send.mock.calls.at(-1)![0] as number;
    expect(lpNight).toBeLessThan(2000);
    engine.setNight(false);
    expect(lp.mock.calls.at(-1)![0]).toBeGreaterThan(lpNight);
    expect(send.mock.calls.at(-1)![0]).toBeLessThan(sendNight);
  });

  it("suspends and resumes the context only while on", async () => {
    const { engine, ctx } = setup();
    engine.suspend();
    expect(ctx.suspend).not.toHaveBeenCalled();
    await engine.setOn(true);
    engine.suspend();
    expect(ctx.suspend).toHaveBeenCalledTimes(1);
    ctx.resume.mockClear();
    engine.resume();
    expect(ctx.resume).toHaveBeenCalledTimes(1);
  });
});
