"use client";

import { useState } from "react";
import type { Award } from "./GameProvider";
import { useGame } from "./GameProvider";

/** «🧺 Сандыққа» in the word popup (logged in only). No points: the word only goes into the chest. */
export function ChestButton({ lemmaId }: { lemmaId: string }) {
  const game = useGame();
  const [busy, setBusy] = useState(false);
  if (!game || game.status !== "in") return null;
  const inChest = game.chest.has(lemmaId);

  const onClick = async () => {
    if (inChest || busy) return;
    setBusy(true);
    const r = await game.post<Award>("/api/sandyq", { lemmaId });
    setBusy(false);
    if (!r) return;
    game.markInChest(lemmaId);
    if (r.badges.length) game.award(r, []);
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={inChest || busy}
      className="inline-flex min-h-11 cursor-pointer items-center rounded-[4px] border-2 border-ink bg-gold-soft px-4 py-2 text-[15px] font-extrabold text-ink shadow-[3px_3px_0_var(--color-ink)] hover:bg-[color-mix(in_srgb,var(--color-gold)_45%,var(--color-card))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_var(--color-ink)] disabled:cursor-default disabled:translate-x-0 disabled:translate-y-0 disabled:border-ink/30 disabled:bg-paper disabled:text-muted disabled:shadow-none"
    >
      {inChest ? "Сандыққа салынды" : "🧺 Сандыққа"}
    </button>
  );
}
