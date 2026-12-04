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

/** A streamed <audio>: records src assignments; the test fires "playing" / "error" itself. */
class FakeAudio extends EventTarget {
  loop = false;
  preload = "auto";
  paused = true;
  readyState = 0;
  error: { code: number } | null = null;
  srcSets: string[] = [];
  private _src = "";
  get src() {
    return this._src;
  }
  set src(v: string) {
    this._src = v;
    this.error = null;
    this.srcSets.push(v);
  }
  play = vi.fn(() => {
    this.paused = false;
    return Promise.resolve();
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  fire(type: string) {
    this.dispatchEvent(new Event(type));
  }
  fail(code: number) {
    this.error = { code };
    this.fire("error");
  }
}

function makeCtx() {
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
    createBufferSource: vi.fn(() => node({ buffer: null, loop: false })),
    createMediaElementSource: vi.fn((el: unknown) => node({ mediaElement: el })),
  };
  return ctx;
}

function setup() {
  const ctx = makeCtx();
  const audio = new FakeAudio();
  const ctxFactory = vi.fn(() => ctx as unknown as AudioContext);
  const audioFactory = vi.fn(() => audio as unknown as HTMLAudioElement);
  const engine = new MusicEngine({ ctxFactory, audioFactory });
  return { engine, ctx, ctxFactory, audioFactory, audio };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("MusicEngine", () => {
  it("does nothing on construction", () => {
    const { ctxFactory, audioFactory, engine } = setup();
    expect(ctxFactory).not.toHaveBeenCalled();
    expect(audioFactory).not.toHaveBeenCalled();
    expect(engine.source).toBe("none");
  });

  it("creates the context and starts the streamed küy synchronously inside setOn (the user gesture)", () => {
    const { engine, ctx, audio } = setup();
    void engine.setOn(true);
    // Nothing awaited yet: Safari only unlocks audio inside the click.
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    expect(ctx.createMediaElementSource).toHaveBeenCalledWith(audio);
    expect(audio.srcSets).toEqual(["/muzyka/kuy.mp3"]);
    expect(audio.loop).toBe(true);
    expect(audio.preload).toBe("none");
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(ctx.decodeAudioData).not.toHaveBeenCalled();
  });

  it("creates the context and the element once and sets the src once, even after toggling again", async () => {
    const { engine, ctxFactory, audioFactory, audio } = setup();
    await engine.setOn(true);
    await engine.setOn(false);
    expect(audio.pause).toHaveBeenCalled();
    await engine.setOn(true);
    expect(ctxFactory).toHaveBeenCalledTimes(1);
    expect(audioFactory).toHaveBeenCalledTimes(1);
    expect(audio.srcSets).toHaveLength(1);
    expect(audio.play).toHaveBeenCalledTimes(2);
  });

  it("plays the generated music until the element plays, then crossfades to the file", async () => {
    const { engine, audio } = setup();
    await engine.setOn(true);
    expect(engine.source).toBe("generated");
    expect(engine.melody!.gain.setTargetAtTime).not.toHaveBeenCalledWith(0, expect.anything(), expect.anything());
    audio.readyState = 4;
    audio.fire("playing");
    expect(engine.source).toBe("file");
    expect(engine.melody!.gain.setTargetAtTime).toHaveBeenCalledWith(0, expect.anything(), expect.anything());
  });

  it("keeps the generated music on a media error, with no unhandled rejection, and never re-downloads", async () => {
    const seen = vi.fn();
    process.on("unhandledRejection", seen);
    const { engine, audio } = setup();
    await engine.setOn(true);
    audio.fail(4); // MEDIA_ERR_SRC_NOT_SUPPORTED (also what a 404 gives)
    await vi.advanceTimersByTimeAsync(10);
    expect(engine.source).toBe("generated");
    await engine.setOn(false);
    await expect(engine.setOn(true)).resolves.toBeUndefined();
    expect(engine.source).toBe("generated");
    expect(audio.srcSets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(10);
    process.off("unhandledRejection", seen);
    expect(seen).not.toHaveBeenCalled();
  });

  it("retries the file on the next toggle after a network error", async () => {
    const { engine, audio } = setup();
    await engine.setOn(true);
    audio.fail(2); // MEDIA_ERR_NETWORK
    expect(engine.source).toBe("generated");
    await engine.setOn(false);
    await engine.setOn(true);
    expect(audio.srcSets).toHaveLength(2);
    audio.fire("playing");
    expect(engine.source).toBe("file");
  });

  it("falls back to the generated music if the file breaks while playing", async () => {
    const { engine, audio } = setup();
    await engine.setOn(true);
    audio.fire("playing");
    expect(engine.source).toBe("file");
    audio.fail(2);
    expect(engine.source).toBe("generated");
  });

  it("uses an element already routed into the context in the click, without reloading it", async () => {
    const ctx = makeCtx();
    const audio = new FakeAudio();
    audio.src = "/muzyka/kuy.mp3";
    audio.paused = false;
    audio.readyState = 4;
    const media = ctx.createMediaElementSource(audio);
    ctx.createMediaElementSource.mockClear();
    const engine = new MusicEngine({
      ctxFactory: () => ctx as unknown as AudioContext,
      media: media as unknown as MediaElementAudioSourceNode,
    });
    await engine.setOn(true);
    expect(ctx.createMediaElementSource).not.toHaveBeenCalled();
    expect(media.connect).toHaveBeenCalled();
    expect(audio.srcSets).toHaveLength(1);
    expect(engine.source).toBe("file");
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

  it("suspends and resumes the context and the element only while on", async () => {
    const { engine, ctx, audio } = setup();
    engine.suspend();
    expect(ctx.suspend).not.toHaveBeenCalled();
    await engine.setOn(true);
    engine.suspend();
    expect(ctx.suspend).toHaveBeenCalledTimes(1);
    expect(audio.pause).toHaveBeenCalledTimes(1);
    ctx.resume.mockClear();
    audio.play.mockClear();
    engine.resume();
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    expect(audio.play).toHaveBeenCalledTimes(1);
  });
});
