"use client";

import { useEffect, useRef } from "react";

import { parseTheme, useTheme } from "@/lib/theme";

import { pickQuality } from "./quality";
import { createScene, NoWebGLError, type SceneHandle } from "./scene";

/** The prototype's paper grain over the scene (an SVG noise tile, no colour literals). */
const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .3 0 0 0 0 .27 0 0 0 0 .22 0 0 0 .9 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const isNight = () => parseTheme(document.documentElement.dataset.theme) === "night";

/**
 * The 3D steppe. Fills its positioned parent (`absolute inset-0`). Client only: load it with
 * `next/dynamic(..., { ssr: false })` so three.js stays out of every other route.
 *
 * - `skipIntro`: true at mount puts the camera straight at the yurt; turning it from false to true
 *   later plays the 4.5 s camera move from the sky.
 * - `onFallback`: called once when there is no WebGL, the context is lost, or the device stays too slow.
 *   The parent then shows the poster; the canvas is already freed.
 * - The theme follows `<html data-theme>` and the `"ertegi-theme"` event.
 * - Sets `data-dala-ready="1"` on the canvas once the camera and the day/night fade have settled.
 */
export function DalaCanvas({ skipIntro, onFallback }: { skipIntro: boolean; onFallback(): void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<SceneHandle | null>(null);
  const fallbackRef = useRef(onFallback);
  const skipRef = useRef(skipIntro);
  const [theme] = useTheme();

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

  const night = theme === "night";
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full" />
      <div
        className="absolute inset-0"
        style={{ backgroundImage: GRAIN, mixBlendMode: night ? "screen" : "multiply", opacity: night ? 0.05 : 0.13 }}
      />
    </div>
  );
}
