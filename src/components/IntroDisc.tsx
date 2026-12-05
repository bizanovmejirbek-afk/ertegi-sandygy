"use client";

import { useEffect, useState } from "react";

import { markIntroSeen, useIntro } from "@/lib/intro";

import { useMusic } from "./MusicProvider";

/** How long the disc takes to grow and fade away (the prototype's 1.6 s). */
const LEAVE_MS = 1600;

/**
 * The once-per-session paper disc over the 3D scene: «ЕРТЕГІ САНДЫҒЫ», «Бастау» (music on) and
 * «Дыбыссыз бастау». Not a modal (spec §5): no dialog role, no focus trap, no Escape; it covers only
 * the scene, so the header and the catalogue stay usable underneath.
 *
 * On the server it renders hidden; `<html data-intro="show">` (set before paint) shows it on a first visit.
 */
export function IntroDisc({ onEnter }: { onEnter(): void }) {
  const intro = useIntro();
  const { start } = useMusic();
  const [phase, setPhase] = useState<"idle" | "leaving" | "gone">("idle");

  useEffect(() => {
    if (phase !== "leaving") return;
    const t = setTimeout(() => setPhase("gone"), LEAVE_MS);
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === "gone" || (phase === "idle" && intro === "seen")) return null;

  const enter = (withMusic: boolean) => {
    if (withMusic) start();
    markIntroSeen();
    setPhase("leaving");
    onEnter();
  };
  const leaving = phase === "leaving";
  // Server HTML: hidden unless the pre-paint script marked a first visit. In the browser the store knows.
  const shown = intro === "unknown" ? "hidden [html[data-intro=show]_&]:grid" : "grid";

  return (
    <div
      aria-hidden={leaving || undefined}
      inert={leaving}
      className={`pointer-events-none absolute inset-0 z-10 place-items-center px-4 transition-opacity duration-[1600ms] ease-out motion-reduce:transition-none ${shown} ${leaving ? "opacity-0" : ""}`}
    >
      <div
        className={`pointer-events-auto relative flex aspect-square w-[min(380px,82vw,52svh)] flex-col items-center justify-center gap-3 rounded-full border-2 border-ink bg-paper text-center text-ink shadow-[4px_4px_0_var(--color-ink)] transition-transform duration-[1600ms] ease-[cubic-bezier(.7,0,.2,1)] motion-reduce:transition-none ${leaving ? "scale-[4]" : ""}`}
      >
        <span aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-full border border-ink/35" />
        {/* w-min: one word per line, as in the prototype, with the title kept as one text. */}
        <p className="m-0 w-min font-tale text-[26px] leading-[1.15] font-extrabold tracking-[.16em] sm:text-[31px]">
          ЕРТЕГІ САНДЫҒЫ
        </p>
        <p className="m-0 font-tale text-[15px] text-muted italic">төрт халықтың ертегі әлемі</p>
        <button
          type="button"
          onClick={() => enter(true)}
          className="mt-2 inline-flex min-h-11 cursor-pointer items-center rounded-[4px] border-2 border-ink bg-ink px-[30px] py-2 font-ui text-[15px] font-semibold tracking-[.04em] text-paper hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus"
        >
          Бастау
        </button>
        <button
          type="button"
          onClick={() => enter(false)}
          className="inline-flex min-h-11 cursor-pointer items-center px-3 font-ui text-[13px] font-medium text-muted underline underline-offset-3 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Дыбыссыз бастау
        </button>
      </div>
    </div>
  );
}
