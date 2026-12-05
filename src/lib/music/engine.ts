import { GeneratedMusic, impulse } from "./generated";
import { KUY_URL, newAudioContext, newKuyAudio, playQuietly } from "./unlock";

export type MusicSource = "none" | "generated" | "file";

export interface MusicEngineOptions {
  ctxFactory?: () => AudioContext;
  /** The küy element (default: a looping `<audio preload="none">`). */
  audioFactory?: () => HTMLAudioElement;
  /** A küy element already routed into the context inside the click (see unlock.ts); used instead of audioFactory. */
  media?: MediaElementAudioSourceNode;
  url?: string;
}

/** idle: no src yet; loading: src set, not yet playing; retry: network error, may load again; dead: never again. */
type FileState = "idle" | "loading" | "retry" | "dead";

const LEVEL = 0.75;
const FADE_IN = 2;
const LP_DAY = 6000;
const LP_NIGHT = 1400;
const SEND_DAY = 0.25;
const SEND_NIGHT = 0.5;
const MEDIA_ERR_NETWORK = 2;
const HAVE_FUTURE_DATA = 3;

/** Site music: the recorded küy, streamed and looped through an <audio> element, with generated music as the
 *  instant fallback. Nothing is created or fetched until the first setOn(true); the synchronous part of setOn
 *  (context resume, element play) runs inside the caller's click so Safari/iOS unlocks the audio. */
export class MusicEngine {
  source: MusicSource = "none";
  melody: GainNode | null = null;
  fileLowpass: BiquadFilterNode | null = null;
  reverbSend: GainNode | null = null;

  private readonly ctxFactory: () => AudioContext;
  private readonly audioFactory: () => HTMLAudioElement;
  private readonly url: string;
  private media: MediaElementAudioSourceNode | null;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private fileGain: GainNode | null = null;
  private audio: HTMLAudioElement | null = null;
  private fileState: FileState = "idle";
  private generated: GeneratedMusic | null = null;
  private on = false;
  private night = false;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(opts: MusicEngineOptions = {}) {
    this.ctxFactory = opts.ctxFactory ?? newAudioContext;
    this.audioFactory = opts.audioFactory ?? newKuyAudio;
    this.media = opts.media ?? null;
    this.url = opts.url ?? KUY_URL;
  }

  async setOn(on: boolean): Promise<void> {
    this.on = on;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    if (!on) {
      this.audio?.pause();
      if (!this.ctx || !this.master) return;
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
      this.generated?.stop();
      const ctx = this.ctx;
      this.idleTimer = setTimeout(() => {
        if (!this.on) void ctx.suspend().catch(() => {});
      }, 2000);
      return;
    }
    // Synchronous until the first await: still inside the click.
    if (!this.ctx) this.build();
    const ctx = this.ctx!;
    const resumed = ctx.state === "running" ? Promise.resolve() : ctx.resume().catch(() => {});
    this.playFile();
    await resumed;
    if (!this.on) return;
    const t = ctx.currentTime;
    const g = this.master!.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(LEVEL, t + FADE_IN);
    this.generated!.start();
    if (this.source === "none") this.source = "generated";
  }

  setNight(n: boolean): void {
    this.night = n;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.generated?.setNight(n);
    this.fileLowpass?.frequency.setTargetAtTime(n ? LP_NIGHT : LP_DAY, t, 1);
    this.reverbSend?.gain.setTargetAtTime(n ? SEND_NIGHT : SEND_DAY, t, 1);
  }

  /** Tab hidden: stop the audio clock and the stream. */
  suspend(): void {
    if (!this.on || !this.ctx) return;
    void this.ctx.suspend().catch(() => {});
    this.audio?.pause();
  }

  resume(): void {
    if (!this.on || !this.ctx) return;
    void this.ctx.resume().catch(() => {});
    if (this.audio && this.fileState === "loading") playQuietly(this.audio);
  }

  private build(): void {
    const c = (this.ctx = this.ctxFactory());
    this.master = c.createGain();
    this.master.gain.value = 0;
    this.master.connect(c.destination);

    // File chain: element -> fileGain -> lowpass -> (dry | reverb send) -> master.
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

    try {
      this.media ??= c.createMediaElementSource(this.audioFactory());
    } catch {
      this.media = null; // no media element support: generated music only
    }
    if (!this.media) {
      this.fileState = "dead";
      return;
    }
    this.media.connect(this.fileGain);
    const a = (this.audio = this.media.mediaElement as HTMLAudioElement);
    a.loop = true;
    if (!a.src) a.preload = "none";
    a.addEventListener("playing", () => this.onPlaying());
    a.addEventListener("error", () => this.onError());
    // An element primed in the click may already have loaded, played or failed before this module arrived.
    if (a.src) {
      this.fileState = "loading";
      if (a.error) this.onError();
      else if (!a.paused && a.readyState >= HAVE_FUTURE_DATA) this.onPlaying();
    }
  }

  /** Set the src the first time (or again after a network error) and play: the stream starts on its own. */
  private playFile(): void {
    const a = this.audio;
    if (!a || this.fileState === "dead") return;
    if (this.fileState === "idle" || this.fileState === "retry") {
      this.fileState = "loading";
      a.src = this.url;
    }
    playQuietly(a);
  }

  /** The element is really playing: crossfade from the generated melody to the küy. */
  private onPlaying(): void {
    if (!this.on || this.source === "file" || !this.ctx) return;
    this.fileGain!.gain.setTargetAtTime(1, this.ctx.currentTime, 0.7);
    this.generated!.setMelodic(false);
    this.source = "file";
  }

  /** A network error may be retried on a later toggle; a decode or format error (a 404 too) is final. */
  private onError(): void {
    const code = this.audio?.error?.code;
    this.fileState = code === MEDIA_ERR_NETWORK ? "retry" : "dead";
    if (this.source === "file" && this.ctx) {
      this.fileGain!.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
      this.generated!.setMelodic(true);
      this.source = "generated";
    }
  }
}
