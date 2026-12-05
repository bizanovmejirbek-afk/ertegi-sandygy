"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { DalaCanvasProps } from "@/components/dala/DalaCanvas";
import { useIntro } from "@/lib/intro";
import { useTheme, type Theme } from "@/lib/theme";

import { posterTheme } from "./dala/poster";
import { IntroDisc } from "./IntroDisc";

/** three.js stays in this chunk only: client-side, home page only. Fades in over the poster once mounted. */
const DalaCanvas = dynamic(
  async () => {
    const { DalaCanvas: Canvas } = await import("@/components/dala/DalaCanvas");
    return function FadingDala(props: DalaCanvasProps) {
      return (
        <div className="absolute inset-0 transition-opacity duration-1000 starting:opacity-0 motion-reduce:transition-none">
          <Canvas {...props} />
        </div>
      );
    };
  },
  { ssr: false },
);

const noSubscribe = () => () => {};

/** `?poster=day|night` (scripts/dala-posters.ts, dev server only): only the scene, forced theme, camera at the yurt. */
function usePosterMode(): Theme | null {
  return useSyncExternalStore(noSubscribe, () => posterTheme(window.location.search), () => null);
}

const REDUCE = "(prefers-reduced-motion: reduce)";
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia?.(REDUCE);
      m?.addEventListener("change", cb);
      return () => m?.removeEventListener("change", cb);
    },
    () => window.matchMedia?.(REDUCE).matches ?? false,
    () => false,
  );
}

const POSTER = "pointer-events-none absolute inset-0 size-full object-cover";

/**
 * Home page top: the 3D steppe (poster first, canvas over it), the boxless hero text and, once per
 * session, the intro disc. While the disc shows the text waits (CSS on `<html data-intro>`, set before paint).
 */
export function DalaHero() {
  const [theme] = useTheme();
  const intro = useIntro();
  const poster = usePosterMode();
  const reducedMotion = useReducedMotion();
  const [entered, setEntered] = useState(false);
  const [fellBack, setFellBack] = useState(false);
  const ctaRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!poster) return;
    // Not saved: the poster script's theme must not stick to a real visitor's browser.
    document.documentElement.dataset.theme = poster;
    window.dispatchEvent(new CustomEvent<Theme>("ertegi-theme", { detail: poster }));
  }, [poster]);

  const onFallback = useCallback(() => setFellBack(true), []);
  const onEnter = useCallback(() => {
    setEntered(true);
    // The pressed button is going away: keep the focus in the hero, on its next step.
    ctaRef.current?.focus({ preventScroll: true });
  }, []);

  // "The intro is no longer awaited": at mount the camera starts at the yurt; false→true flies it in.
  const skipIntro = poster !== null || reducedMotion || entered || intro === "seen";

  return (
    // min-h: on landscape phones (e.g. 844×390, 667×375) 60/78svh is shorter than the text block and clipped the CTA.
    <section className="relative h-[60svh] min-h-[22rem] overflow-hidden bg-paper-2 md:h-[78svh]">
      {!poster && (
        <>
          <img
            src="/dala/kunduz.jpg"
            alt=""
            aria-hidden="true"
            width={1600}
            height={780}
            loading="lazy"
            decoding="async"
            fetchPriority={theme === "day" ? "high" : "low"}
            className={`${POSTER} [html[data-theme=night]_&]:hidden`}
          />
          <img
            src="/dala/tun.jpg"
            alt=""
            aria-hidden="true"
            width={1600}
            height={780}
            loading="lazy"
            decoding="async"
            fetchPriority={theme === "night" ? "high" : "low"}
            className={`${POSTER} hidden [html[data-theme=night]_&]:block`}
          />
        </>
      )}

      {intro !== "unknown" && !fellBack && <DalaCanvas skipIntro={skipIntro} onFallback={onFallback} />}

      {!poster && (
        <>
          <div
            data-hero-text
            className="absolute top-[6%] right-[6vw] left-[5vw] max-w-[680px] text-ink transition-opacity delay-[800ms] duration-[1400ms] [text-shadow:0_0_14px_color-mix(in_srgb,var(--color-paper)_70%,transparent),0_2px_28px_color-mix(in_srgb,var(--color-paper)_60%,transparent)] motion-reduce:transition-none md:top-[11%] [html[data-intro=show]_&]:pointer-events-none [html[data-intro=show]_&]:opacity-0"
          >
            <p className="m-0 mb-[18px] font-ui text-xs font-medium tracking-[.28em] text-ink/80 uppercase">
              Қазақ · Өзбек · Татар · Қырғыз
            </p>
            <h1 className="m-0 mb-5 font-tale text-[clamp(40px,5vw,72px)] leading-[.98] font-extrabold tracking-[-.025em]">
              {/* Each line stays whole on wider screens (at 1440px «—» used to wrap alone). */}
              <span className="sm:whitespace-nowrap">Төрт халық —</span> <br />
              <span className="sm:whitespace-nowrap">
                {/* Upright, not italic: the Cyrillic italic «б» reads like «δ» to children.
                    The focus token is the darker gold, so it keeps text contrast in both themes. */}
                <span className="text-focus">бір</span> ертегі әлемі
              </span>
            </h1>
            <p className="m-0 mb-7 max-w-[38ch] font-ui text-[15.5px] leading-[1.55] font-medium text-ink sm:text-[17px]">
              Киіз үйге кір, ертегі оқы, сөздерін салыстыр, жасырын құпияларды тап.
            </p>
            <a
              ref={ctaRef}
              href="#ertegiler"
              tabIndex={intro === "show" && !entered ? -1 : undefined}
              className="inline-flex items-center gap-3.5 rounded-[4px] bg-ink py-[15px] pr-6 pl-[26px] font-ui text-base font-semibold text-paper no-underline transition-[gap] duration-200 [text-shadow:none] hover:gap-5 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus"
            >
              Ертегілерді оқу <span aria-hidden="true">→</span>
            </a>
          </div>
          <IntroDisc onEnter={onEnter} />
        </>
      )}
    </section>
  );
}
