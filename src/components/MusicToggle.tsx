"use client";

import { useMusic } from "./MusicProvider";

/** Round 44×44 music switch with a four-bar equaliser, animated only while playing. */
export function MusicToggle() {
  const { on, toggle } = useMusic();
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? "Музыканы өшіру" : "Музыканы қосу"}
      onClick={toggle}
      className="grid size-11 cursor-pointer place-items-center rounded-full border-[1.5px] border-ink bg-transparent p-0 text-ink hover:bg-ink/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <span className={`eq-bars${on ? " eq-playing" : ""}`} aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </span>
    </button>
  );
}
