"use client";

import { useEffect, useRef } from "react";

import { parseTheme } from "@/lib/theme";

import { pickQuality } from "./quality";
import { createScene, NoWebGLError, type SceneHandle } from "./scene";

const isNight = () => parseTheme(document.documentElement.dataset.theme) === "night";

/**
 * The 3D steppe. Fills its positioned parent (`absolute inset-0`). Client only: load it with
 * `next/dynamic(..., { ssr: false })` so three.js stays out of every other route.
 *
 * - `skipIntro` means "the intro is no longer awaited":
 *   - true at mount: the camera starts at the yurt;
 *   - false at mount: the camera waits in the sky;
 *   - false→true: the camera flies in (the 4.5 s camera move).
 * - `onFallback`: called once when there is no WebGL, the context is lost, or the device stays too slow.
 *   The parent then shows the poster; the canvas is already freed.
 * - The theme follows `<html data-theme>` and the `"ertegi-theme"` event.
 * - Sets `data-dala-ready="1"` on the canvas once the camera and the day/night fade have settled.
 */
export type DalaCanvasProps = {
  /**
   * `skipIntro` means "the intro is no longer awaited":
   * - true at mount: the camera starts at the yurt;
   * - false at mount: the camera waits in the sky;
   * - false→true: the camera flies in.
   */
  skipIntro: boolean;
  /** Called once when there is no WebGL, the context is lost, or the device stays too slow. */
  onFallback(): void;
};

export function DalaCanvas({ skipIntro, onFallback }: DalaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<SceneHandle | null>(null);
  const fallbackRef = useRef(onFallback);
  const skipRef = useRef(skipIntro);

  useEffect(() => {
    fallbackRef.current = onFallback;
  }, [onFallback]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    let handle: SceneHandle | null = null;
    let fellBack = false;
    let hidden = document.hidden;
    let inView = true;
    let io: IntersectionObserver | null = null;

    const sync = () => {
      if (!hidden && inView) handle?.resume();
      else handle?.pause();
    };
    const onVisibility = () => {
      hidden = document.hidden;
      sync();
    };
    const onTheme = () => handle?.setNight(isNight());
    const teardown = () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("ertegi-theme", onTheme);
      canvas.removeEventListener("webglcontextlost", fallBack);
      io?.disconnect();
      io = null;
      handle?.dispose();
      handle = null;
      handleRef.current = null;
    };
    function fallBack() {
      if (fellBack) return;
      fellBack = true;
      teardown();
      fallbackRef.current();
    }

    try {
      handle = createScene(canvas, {
        quality: pickQuality({ width: window.innerWidth, height: window.innerHeight, cores: navigator.hardwareConcurrency || 4 }),
        reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
        night: isNight(),
        skipIntro: skipRef.current,
        onFallback: fallBack,
      });
    } catch (err) {
      if (!(err instanceof NoWebGLError)) console.warn("dala: scene failed, showing the poster", err);
      fallBack();
      return;
    }
    handleRef.current = handle;

    canvas.addEventListener("webglcontextlost", fallBack);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("ertegi-theme", onTheme);
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        sync();
      });
      io.observe(canvas);
    }
    sync();
    return teardown;
  }, []);

  useEffect(() => {
    if (skipIntro) handleRef.current?.playIntro();
  }, [skipIntro]);

  // No grain layer here: the site-wide paper grain (globals.css `body::after`, the prototype's own .grain values)
  // already lies over the scene; a second one made the port darker and noisier than the prototype.
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />
    </div>
  );
}
