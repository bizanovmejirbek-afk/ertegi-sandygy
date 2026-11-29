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
      className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-gold/50 bg-[#F3E3BF] px-4 py-2 text-[15px] font-extrabold text-ink hover:bg-[#ecd6a6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-default disabled:border-paper-2 disabled:bg-paper disabled:text-muted"
    >
      {inChest ? "Сандыққа салынды" : "🧺 Сандыққа"}
    </button>
  );
}
