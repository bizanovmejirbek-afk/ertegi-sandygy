import type { Metadata } from "next";
import { WordChest } from "@/components/game/WordChest";
import { NO_INDEX } from "@/lib/site";

export const metadata: Metadata = { title: "Сөз сандығым — Ертегі сандығы", robots: NO_INDEX };

/** Static shell; the chest and the game load on the client from /api/sandyq (session cookie). */
export default function SandyqPage() {
  return (
    <main className="mx-auto w-full max-w-[720px] px-5 pb-20 pt-6">
      <h1 className="font-tale text-3xl font-bold text-ink">Сөз сандығым</h1>
      <WordChest />
    </main>
  );
}
