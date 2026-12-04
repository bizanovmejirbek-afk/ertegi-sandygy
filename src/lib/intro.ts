import { useSyncExternalStore } from "react";

import { INTRO_KEY } from "./intro-script";

export { INTRO_KEY } from "./intro-script";

const EVENT = "ertegi-intro";

/** "seen" / "show" in the browser, "unknown" while rendering on the server (the static page serves both). */
export type IntroState = "seen" | "show" | "unknown";

function read(): IntroState {
  try {
    return sessionStorage.getItem(INTRO_KEY) ? "seen" : "show";
  } catch {
    return "seen";
  }
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

export function useIntro(): IntroState {
  return useSyncExternalStore(subscribe, read, () => "unknown");
}

/** The disc was dismissed: remember it for the session and let the hero text fade in. */
export function markIntroSeen(): void {
  try {
    sessionStorage.setItem(INTRO_KEY, "1");
  } catch {
    /* storage blocked: the disc is gone for this page view anyway */
  }
  document.documentElement.dataset.intro = "seen";
  window.dispatchEvent(new Event(EVENT));
}
