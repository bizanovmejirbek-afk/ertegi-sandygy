"use client";

import { useRef } from "react";
import type { Award } from "./GameProvider";
import { MARKER } from "./HiddenObject";
import { useGame } from "./GameProvider";

/** A tiny ✦ in the text. Found: +5 and «Жаңа ертегі ашылды!»; the opened tale becomes «Келесі ертегі». */
export function SecretMark({ id }: { id: string }) {
  const game = useGame();
  const busy = useRef(false);
  if (!game || game.status !== "in") return null;
  const found = game.finds.has(id);

  const onClick = async () => {
    if (found || busy.current) return;
    busy.current = true;
    try {
      const r = await game.post<Award & { opened?: string }>("/api/tabu", { slug: game.slug, kind: "secret", id });
      if (!r) return;
      game.markFound(id);
      if (r.opened) game.openSecret(r.opened);
      game.award(r, [...(r.points > 0 ? [`+${r.points} ұпай!`] : []), "Жаңа ертегі ашылды!"]);
    } finally {
      busy.current = false;
    }
  };

  return (
    <button
      type="button"
      aria-label="Құпия белгі"
      data-found={found}
      onClick={onClick}
      className={`${MARKER} text-[13px] ${found ? "text-gold" : "text-muted/60 hover:bg-paper-2 hover:text-gold"}`}
    >
      <span aria-hidden="true">✦</span>
    </button>
  );
}
