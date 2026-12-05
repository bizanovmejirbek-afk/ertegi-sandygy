import type { Metadata } from "next";
import { Rating } from "@/components/game/Rating";
import { NO_INDEX } from "@/lib/site";

export const metadata: Metadata = { title: "Сыныбым — Ертегі сандығы", robots: NO_INDEX };

/** Static shell; the rating, badges and secrets load on the client (session cookie). */
export default function SynypPage() {
  return (
    <main className="mx-auto w-full max-w-[720px] px-5 pb-20 pt-6">
      <h1 className="font-tale text-3xl font-bold text-ink">Сыныбым</h1>
      <Rating />
    </main>
  );
}
