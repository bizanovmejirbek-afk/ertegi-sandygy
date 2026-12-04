"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { MusicEngine } from "@/lib/music/engine";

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

/** Owns the music engine. Nothing is loaded or played until toggle() or start() is called from a click;
 *  the engine module is then imported on demand so it stays out of every page's first-load JS. */
export function MusicProvider({ children, engine: injected }: { children: ReactNode; engine?: MusicEngine }) {
  const [on, setOn] = useState(false);
  const onRef = useRef(false);
  const engineRef = useRef<MusicEngine | null>(injected ?? null);
  const seqRef = useRef(0);
  const loadingRef = useRef<Promise<MusicEngine> | null>(null);

  const loadEngine = useCallback((): Promise<MusicEngine> => {
    if (!loadingRef.current) {
      loadingRef.current = import("@/lib/music/engine").then(({ MusicEngine: Engine }) => {
        const e = new Engine();
        e.setNight(document.documentElement.dataset.theme === "night");
        engineRef.current = e;
        return e;
      });
      // A failed import may be retried on the next click.
      loadingRef.current.catch(() => {
        loadingRef.current = null;
      });
    }
    return loadingRef.current;
  }, []);

  const set = useCallback(
    (next: boolean) => {
      onRef.current = next;
      const seq = ++seqRef.current;
      setOn(next);
      const run = (e: MusicEngine) => {
        // Only the latest click counts (toggled off while loading: end silent).
        if (seqRef.current !== seq) return;
        e.setOn(next).catch(() => {
          /* no Web Audio: the button simply stays a silent toggle */
        });
      };
      if (engineRef.current) run(engineRef.current);
      else if (next) loadEngine().then(run, () => {});
    },
    [loadEngine],
  );
  const toggle = useCallback(() => set(!onRef.current), [set]);
  const start = useCallback(() => {
    if (!onRef.current) set(true);
  }, [set]);

  useEffect(() => {
    const onVisibility = () => (document.hidden ? engineRef.current?.suspend() : engineRef.current?.resume());
    const onTheme = (e: Event) => engineRef.current?.setNight((e as CustomEvent<string>).detail === "night");
    engineRef.current?.setNight(document.documentElement.dataset.theme === "night");
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("ertegi-theme", onTheme);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("ertegi-theme", onTheme);
    };
  }, []);

  const value = useMemo(() => ({ on, toggle, start }), [on, toggle, start]);
  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>;
}
