// Child's device storage (browser only). The name never leaves this browser.

export const KEYS = {
  code: "es_code",
  number: "es_number",
  name: "es_name",
  /** sessionStorage: «Сен …-сің бе?» was answered in this browser session. */
  checked: "es_checked",
} as const;

/** Fired on window after login, name change or logout so the header badge re-checks. */
export const SESSION_EVENT = "es-session";

function safe<T>(f: () => T, fallback: T): T {
  try {
    return f();
  } catch {
    return fallback;
  }
}

export const local = {
  get: (k: string) => safe(() => localStorage.getItem(k), null),
  set: (k: string, v: string) => safe(() => localStorage.setItem(k, v), undefined),
  remove: (k: string) => safe(() => localStorage.removeItem(k), undefined),
};

export const session = {
  get: (k: string) => safe(() => sessionStorage.getItem(k), null),
  set: (k: string, v: string) => safe(() => sessionStorage.setItem(k, v), undefined),
};

export function announceSession(): void {
  window.dispatchEvent(new Event(SESSION_EVENT));
}
