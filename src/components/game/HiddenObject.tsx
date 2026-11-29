"use client";

import { useRef } from "react";
import type { Award } from "./GameProvider";
import { useGame } from "./GameProvider";

type Props = { id: string; icon: string; nameKk: string };

/** Classes shared with SecretMark: a real button, ≥ 24px hit area, however small the icon looks. */
export const MARKER =
  "mx-0.5 inline-flex h-6 min-w-6 cursor-pointer items-center justify-center rounded-full align-middle font-ui leading-none transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** A faded icon hidden in the text (full version, logged in only). One click: +5 and a glow. */
export function HiddenObject({ id, icon, nameKk }: Props) {
  const game = useGame();
  const busy = useRef(false);
  if (!game || game.status !== "in") return null;
  const found = game.finds.has(id);

  const onClick = async () => {
    if (found || busy.current) return;
    busy.current = true;
    try {
      const r = await game.post<Award>("/api/tabu", { slug: game.slug, kind: "hidden", id });
      if (!r) return;
      game.markFound(id);
      game.award(r, [r.points > 0 ? `+${r.points} ұпай! Сен ${nameKk} таптың` : `Сен ${nameKk} таптың`]);
    } finally {
      busy.current = false;
    }
  };

  return (
    <button
      type="button"
      aria-label={nameKk}
      data-found={found}
      onClick={onClick}
      className={`${MARKER} text-[17px] ${
        found ? "bg-[#F3E3BF] shadow-[0_0_0_3px_rgba(184,137,47,.35),0_0_14px_rgba(184,137,47,.75)]" : "hover:bg-paper-2"
      }`}
    >
      <span aria-hidden="true" className={found ? "opacity-100" : "opacity-[.35]"}>
        {icon}
      </span>
    </button>
  );
}
