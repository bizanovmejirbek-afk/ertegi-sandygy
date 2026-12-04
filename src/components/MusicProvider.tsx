"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { MusicEngine } from "@/lib/music/engine";

interface MusicApi {
  on: boolean;
  toggle(): void;
  /** Start the music if it is not playing (called from a user gesture). */
  start(): void;
}

const NOOP: MusicApi = { on: false, toggle() {}, start() {} };
const MusicContext = createContext<MusicApi>(NOOP);

export function useMusic(): MusicApi {
  return useContext(MusicContext);
}

/** Owns the music engine. Nothing plays until toggle() or start() is called from a click. */
export function MusicProvider({ children, engine: injected }: { children: ReactNode; engine?: MusicEngine }) {
  const [engine] = useState(() => injected ?? new MusicEngine());
  const [on, setOn] = useState(false);
  const onRef = useRef(false);

  const set = useCallback(
    (next: boolean) => {
      onRef.current = next;
      setOn(next);
      engine.setOn(next).catch(() => {
        /* no Web Audio: the button simply stays a silent toggle */
      });
    },
    [engine],
  );
  const toggle = useCallback(() => set(!onRef.current), [set]);
  const start = useCallback(() => {
    if (!onRef.current) set(true);
  }, [set]);

  useEffect(() => {
    const onVisibility = () => (document.hidden ? engine.suspend() : engine.resume());
    const onTheme = (e: Event) => engine.setNight((e as CustomEvent<string>).detail === "night");
    engine.setNight(document.documentElement.dataset.theme === "night");
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("ertegi-theme", onTheme);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("ertegi-theme", onTheme);
    };
  }, [engine]);

  const value = useMemo(() => ({ on, toggle, start }), [on, toggle, start]);
  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>;
}
