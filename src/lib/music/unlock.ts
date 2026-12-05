/** The few Web Audio steps that must run inside the click itself (WebKit unlocks audio only in a user gesture).
 *  Tiny and import-free on purpose: MusicProvider uses it statically, the engine stays a lazy chunk. */

export const KUY_URL = "/muzyka/kuy.mp3";

export interface Unlocked {
  ctx: AudioContext;
  /** The küy element, already routed (silently, until the engine connects it) into `ctx`. */
  media: MediaElementAudioSourceNode | null;
}

export function newAudioContext(): AudioContext {
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) throw new Error("Web Audio is not available");
  return new Ctor();
}

/** A streamed, looping element; it loads nothing until its src is set. */
export function newKuyAudio(): HTMLAudioElement {
  const a = new Audio();
  a.loop = true;
  a.preload = "none";
  return a;
}

/** play() without unhandled rejections (it rejects when paused early, or outside a gesture on iOS). */
export function playQuietly(a: HTMLMediaElement): void {
  try {
    const p = a.play() as Promise<void> | undefined;
    p?.catch?.(() => {});
  } catch {
    /* no media playback */
  }
}

/** Resume the context and start the element: call from a click. */
export function wake(u: Unlocked): void {
  try {
    void u.ctx.resume()?.catch?.(() => {});
  } catch {
    /* ignore */
  }
  if (u.media) playQuietly(u.media.mediaElement);
}

/** Inside a click, before the engine module has loaded: create the context, route the küy element into it
 *  (unconnected, so silent) and start both. Returns null without Web Audio. */
export function unlockAudio(): Unlocked | null {
  let ctx: AudioContext;
  try {
    ctx = newAudioContext();
  } catch {
    return null;
  }
  let media: MediaElementAudioSourceNode | null = null;
  try {
    const audio = newKuyAudio();
    media = ctx.createMediaElementSource(audio);
    audio.src = KUY_URL;
  } catch {
    media = null;
  }
  const u = { ctx, media };
  wake(u);
  return u;
}
