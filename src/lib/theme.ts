import { useCallback, useSyncExternalStore } from "react";

import { THEME_KEY } from "./theme-script";

export { THEME_INIT_SCRIPT, THEME_KEY } from "./theme-script";
export type Theme = "day" | "night";
const EVENT = "ertegi-theme";

export function parseTheme(v: unknown): Theme {
  return v === "night" ? "night" : "day";
}

export function setTheme(t: Theme): void {
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {
    /* storage blocked: the theme still applies for this page */
  }
  window.dispatchEvent(new CustomEvent<Theme>(EVENT, { detail: t }));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
const getSnapshot = (): Theme => parseTheme(document.documentElement.dataset.theme);
const getServerSnapshot = (): Theme => "day";

export function useTheme(): [Theme, (t: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return [theme, useCallback((t: Theme) => setTheme(t), [])];
}
