/** Generated dombra-like music (Web Audio), ported from the dala prototype.
 *  Wind, birds (day) and crickets (night) form a bed; plucks, drone and bow are the "melody". */

const D3 = 146.83;
const PHRASES: Array<Array<number | null>> = [
  [12, null, 10, 7, null, 7, 5, null, 3, 2, null, 0],
  [7, null, 10, 12, null, 14, 12, null, 10, 7, null, null],
  [15, 14, 12, null, 10, null, 12, null, 7, null, 5, 7],
  [0, null, 3, 5, null, 7, 5, 3, 2, null, 0, null],
  [7, 7, 5, null, 3, 5, 7, null, 10, 12, null, null],
];

/** Noise burst with a decaying tail, used as a reverb impulse response. */
export function impulse(ctx: BaseAudioContext, dur: number, decay: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * dur);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return b;
}

export class GeneratedMusic {
  /** Plucks, drone and bow: faded out once the küy file plays. */
  readonly melody: GainNode;
  private readonly bed: GainNode;
  private readonly dayBed: GainNode;
  private readonly nightBed: GainNode;
  private readonly bowBus: GainNode;
  private readonly bus: GainNode;
  private readonly noise: AudioBuffer;
  private droneFilter!: BiquadFilterNode;
  private windGain!: GainNode;
  private verbGain: GainNode;
  private melodic = true;
  private night = false;
  private phrase: Array<number | null> = [];
  private step = 0;
  private nextTime = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly ctx: AudioContext, out: AudioNode) {
    const c = ctx;
    const verb = c.createConvolver();
    verb.buffer = impulse(c, 3.4, 2.6);
    this.verbGain = c.createGain();
    this.verbGain.gain.value = 0.45;
    verb.connect(this.verbGain).connect(out);
    const dry = c.createGain();
    dry.gain.value = 0.8;
    dry.connect(out);
    this.bus = c.createGain();
    this.bus.connect(dry);
    this.bus.connect(verb);
    this.melody = c.createGain();
    this.melody.connect(this.bus);
    this.bed = c.createGain();
    this.bed.connect(this.bus);
    this.dayBed = c.createGain();
    this.dayBed.connect(this.bed);
    this.nightBed = c.createGain();
    this.nightBed.gain.value = 0;
    this.nightBed.connect(this.bed);
    this.bowBus = c.createGain();
    this.bowBus.gain.value = 0;
    this.bowBus.connect(this.melody);
    this.noise = this.noiseBuffer(2);
    this.drone();
    this.wind();
  }

  /** Begin scheduling notes (idempotent). */
  start(): void {
    if (this.timer) return;
    this.nextTime = this.ctx.currentTime + 0.3;
    this.timer = setInterval(() => this.schedule(), 50);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Melody (plucks, drone) on, or off to leave only the quiet bed under the file. */
  setMelodic(on: boolean): void {
    this.melodic = on;
    this.melody.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.8);
    this.bed.gain.setTargetAtTime(on ? 1 : 0.35, this.ctx.currentTime, 0.8);
  }

  setNight(n: boolean): void {
    this.night = n;
    const t = this.ctx.currentTime;
    this.dayBed.gain.setTargetAtTime(n ? 0 : 1, t, 0.8);
    this.nightBed.gain.setTargetAtTime(n ? 1 : 0, t, 0.8);
    this.bowBus.gain.setTargetAtTime(n ? 1 : 0, t, 0.8);
    this.droneFilter.frequency.setTargetAtTime(n ? 220 : 340, t, 1);
    this.windGain.gain.setTargetAtTime(n ? 0.015 : 0.03, t, 1);
    this.verbGain.gain.setTargetAtTime(n ? 0.65 : 0.45, t, 1);
  }

  private noiseBuffer(sec: number): AudioBuffer {
    const c = this.ctx;
    const b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  private lfo(freq: number, depth: number, param: AudioParam): void {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = freq;
    g.gain.value = depth;
    o.connect(g).connect(param);
    o.start();
  }

  private drone(): void {
    const c = this.ctx;
    const f = c.createBiquadFilter();
    const g = c.createGain();
    f.type = "lowpass";
    f.frequency.value = 340;
    f.Q.value = 0.5;
    g.gain.value = 0.055;
    const voices: Array<[number, OscillatorType]> = [
      [73.42, "triangle"],
      [73.6, "triangle"],
      [110, "sine"],
    ];
    for (const [fr, type] of voices) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = fr;
      o.connect(f);
      o.start();
    }
    this.lfo(0.05, 110, f.frequency);
    f.connect(g).connect(this.melody);
    this.droneFilter = f;
  }

  private wind(): void {
    const c = this.ctx;
    const src = c.createBufferSource();
    const bp = c.createBiquadFilter();
    const g = c.createGain();
    src.buffer = this.noise;
    src.loop = true;
    bp.type = "bandpass";
    bp.frequency.value = 520;
    bp.Q.value = 0.6;
    g.gain.value = 0.03;
    this.lfo(0.07, 0.02, g.gain);
    this.lfo(0.031, 260, bp.frequency);
    src.connect(bp).connect(g).connect(this.bed);
    src.start();
    this.windGain = g;
  }

  private pluck(freq: number, t: number, vel: number): void {
    const c = this.ctx;
    const o1 = c.createOscillator();
    const o2 = c.createOscillator();
    const g2 = c.createGain();
    const lp = c.createBiquadFilter();
    const env = c.createGain();
    o1.type = "sawtooth";
    o1.frequency.value = freq;
    o2.type = "triangle";
    o2.frequency.value = freq * 2.004;
    g2.gain.value = 0.3;
    lp.type = "lowpass";
    lp.Q.value = 2.2;
    lp.frequency.setValueAtTime(Math.min(6500, freq * 15), t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 2.2), t + 0.32);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(vel, t + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    o1.connect(lp);
    o2.connect(g2).connect(lp);
    lp.connect(env).connect(this.melody);
    o1.start(t);
    o2.start(t);
    o1.stop(t + 1.6);
    o2.stop(t + 1.6);
  }

  private bow(freq: number, t: number, dur: number): void {
    const c = this.ctx;
    const o = c.createOscillator();
    const vib = c.createOscillator();
    const vg = c.createGain();
    const bp = c.createBiquadFilter();
    const lp = c.createBiquadFilter();
    const e = c.createGain();
    o.type = "sawtooth";
    o.frequency.value = freq;
    vib.frequency.value = 5.2;
    vg.gain.value = freq * 0.007;
    vib.connect(vg).connect(o.frequency);
    bp.type = "bandpass";
    bp.frequency.value = freq * 3;
    bp.Q.value = 0.9;
    lp.type = "lowpass";
    lp.frequency.value = 1700;
    e.gain.setValueAtTime(0.0001, t);
    e.gain.linearRampToValueAtTime(0.06, t + dur * 0.35);
    e.gain.linearRampToValueAtTime(0.04, t + dur * 0.7);
    e.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(bp).connect(lp).connect(e).connect(this.bowBus);
    o.start(t);
    vib.start(t);
    o.stop(t + dur + 0.1);
    vib.stop(t + dur + 0.1);
  }

  private bird(t: number): void {
    const c = this.ctx;
    const pan = c.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    pan.connect(this.dayBed);
    const n = 2 + ((Math.random() * 3) | 0);
    const f0 = 2500 + Math.random() * 1500;
    for (let k = 0; k < n; k++) {
      const s = t + k * 0.13;
      const o = c.createOscillator();
      const e = c.createGain();
      o.frequency.setValueAtTime(f0, s);
      o.frequency.exponentialRampToValueAtTime(f0 * 1.35, s + 0.05);
      o.frequency.exponentialRampToValueAtTime(f0 * 0.9, s + 0.1);
      e.gain.setValueAtTime(0.0001, s);
      e.gain.exponentialRampToValueAtTime(0.022, s + 0.01);
      e.gain.exponentialRampToValueAtTime(0.0001, s + 0.11);
      o.connect(e).connect(pan);
      o.start(s);
      o.stop(s + 0.12);
    }
  }

  private cricket(t: number): void {
    const c = this.ctx;
    const pan = c.createStereoPanner();
    pan.pan.value = Math.random() * 2 - 1;
    pan.connect(this.nightBed);
    const f = 4100 + Math.random() * 500;
    for (let k = 0; k < 3; k++) {
      const s = t + k * 0.055;
      const o = c.createOscillator();
      const e = c.createGain();
      o.frequency.value = f;
      e.gain.setValueAtTime(0.0001, s);
      e.gain.exponentialRampToValueAtTime(0.011, s + 0.005);
      e.gain.exponentialRampToValueAtTime(0.0001, s + 0.035);
      o.connect(e).connect(pan);
      o.start(s);
      o.stop(s + 0.04);
    }
  }

  private schedule(): void {
    const c = this.ctx;
    const night = this.night;
    const eighth = 60 / (night ? 54 : 78) / 2;
    while (this.nextTime < c.currentTime + 0.25) {
      const t = this.nextTime;
      const stroke = this.step % 6;
      if (!this.phrase.length) {
        this.phrase = PHRASES[(Math.random() * PHRASES.length) | 0].slice();
        if (Math.random() < 0.35) this.phrase.push(...Array<null>(6).fill(null));
      }
      const n = this.phrase.shift() ?? null;
      if (this.melodic) {
        const vel = (night ? 0.09 : 0.15) * (stroke % 3 === 0 ? 1.25 : 1);
        const lowStrokes = night ? [0, 3] : [0, 2, 3, 5];
        if (lowStrokes.includes(stroke)) this.pluck(D3, t, vel * 0.45);
        if (n != null && (!night || Math.random() < 0.6)) this.pluck(D3 * Math.pow(2, n / 12), t + 0.012, vel);
        if (night && stroke === 0 && Math.random() < 0.16) {
          this.bow(D3 * Math.pow(2, [0, 3, 5, 7][(Math.random() * 4) | 0] / 12), t, 4.5);
        }
      }
      if (!night && Math.random() < 0.025) this.bird(t);
      if (night && Math.random() < 0.12) this.cricket(t);
      this.step++;
      this.nextTime += eighth * (1 + (Math.random() - 0.5) * 0.04);
    }
  }
}
