import { GeneratedMusic, impulse } from "./generated";

export type MusicSource = "none" | "generated" | "file";

export interface MusicEngineOptions {
  ctxFactory?: () => AudioContext;
  fetchFile?: (url: string) => Promise<ArrayBuffer>;
  url?: string;
}

const DEFAULT_URL = "/muzyka/kuy.mp3";
const LEVEL = 0.75;
const FADE_IN = 2;
const LP_DAY = 6000;
const LP_NIGHT = 1400;
const SEND_DAY = 0.25;
const SEND_NIGHT = 0.5;

function defaultCtx(): AudioContext {
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) throw new Error("Web Audio is not available");
  return new Ctor();
}

async function defaultFetch(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.arrayBuffer();
}

/** Site music: the recorded küy (looped) with generated music as the instant fallback.
 *  Nothing is created or fetched until the first setOn(true). */
export class MusicEngine {
  source: MusicSource = "none";
  melody: GainNode | null = null;
  fileLowpass: BiquadFilterNode | null = null;
  reverbSend: GainNode | null = null;

  private readonly ctxFactory: () => AudioContext;
  private readonly fetchFile: (url: string) => Promise<ArrayBuffer>;
  private readonly url: string;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private fileGain: GainNode | null = null;
  private generated: GeneratedMusic | null = null;
  private loading: Promise<void> | null = null;
  private on = false;
  private night = false;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(opts: MusicEngineOptions = {}) {
    this.ctxFactory = opts.ctxFactory ?? defaultCtx;
    this.fetchFile = opts.fetchFile ?? defaultFetch;
    this.url = opts.url ?? DEFAULT_URL;
  }

  async setOn(on: boolean): Promise<void> {
    this.on = on;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    if (!on) {
      if (!this.ctx || !this.master) return;
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
      this.generated?.stop();
      const ctx = this.ctx;
      this.idleTimer = setTimeout(() => {
        if (!this.on) void ctx.suspend().catch(() => {});
      }, 2000);
      return;
    }
    if (!this.ctx) this.build();
    const ctx = this.ctx!;
    if (ctx.state === "suspended") await ctx.resume().catch(() => {});
    if (!this.on) return;
    const t = ctx.currentTime;
    const g = this.master!.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(LEVEL, t + FADE_IN);
    this.generated!.start();
    if (this.source === "none") this.source = "generated";
    await this.loadFile();
  }

  setNight(n: boolean): void {
    this.night = n;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.generated?.setNight(n);
    this.fileLowpass?.frequency.setTargetAtTime(n ? LP_NIGHT : LP_DAY, t, 1);
    this.reverbSend?.gain.setTargetAtTime(n ? SEND_NIGHT : SEND_DAY, t, 1);
  }

  /** Tab hidden: stop the audio clock. */
  suspend(): void {
    if (this.on && this.ctx) void this.ctx.suspend().catch(() => {});
  }

  resume(): void {
    if (this.on && this.ctx) void this.ctx.resume().catch(() => {});
  }

  private build(): void {
    const c = (this.ctx = this.ctxFactory());
    this.master = c.createGain();
    this.master.gain.value = 0;
    this.master.connect(c.destination);

    // File chain: source -> lowpass -> (dry | reverb send) -> master.
    this.fileGain = c.createGain();
    this.fileGain.gain.value = 0;
    this.fileLowpass = c.createBiquadFilter();
    this.fileLowpass.type = "lowpass";
    this.fileLowpass.frequency.value = LP_DAY;
    const dry = c.createGain();
    dry.gain.value = 0.9;
    this.reverbSend = c.createGain();
    this.reverbSend.gain.value = SEND_DAY;
    const verb = c.createConvolver();
    verb.buffer = impulse(c, 3.4, 2.6);
    this.fileGain.connect(this.fileLowpass);
    this.fileLowpass.connect(dry).connect(this.master);
    this.fileLowpass.connect(this.reverbSend).connect(verb).connect(this.master);

    this.generated = new GeneratedMusic(c, this.master);
    this.melody = this.generated.melody;
    this.setNight(this.night);
  }

  /** Fetch + decode once; a failure leaves the generated music playing and allows a retry. */
  private loadFile(): Promise<void> {
    if (this.source === "file") return Promise.resolve();
    if (!this.loading) {
      this.loading = this.fetchFile(this.url)
        .then((buf) => this.ctx!.decodeAudioData(buf))
        .then((decoded) => this.playFile(decoded))
        .catch(() => {
          this.loading = null;
        });
    }
    return this.loading;
  }

  private playFile(buffer: AudioBuffer): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(this.fileGain!);
    src.start(0);
    const t = ctx.currentTime;
    this.fileGain!.gain.setTargetAtTime(1, t, 0.7);
    this.generated!.setMelodic(false);
    this.source = "file";
  }
}
