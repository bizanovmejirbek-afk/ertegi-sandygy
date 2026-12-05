import type { Metadata } from "next";
import Link from "next/link";
import { AlemMap } from "@/components/alem/AlemMap";
import { MenProvider } from "@/components/game/MenProvider";
import { getAllTales } from "@/lib/content";

export const metadata: Metadata = {
  title: "Ертегі әлемі — Ертегі сандығы",
  description: "Төрт халықтың ертегілері картада: қазақ, өзбек, татар және қырғыз ертегілерін тауып, оқып шық.",
  alternates: { canonical: "/alem" },
};

/** Static page: the tales are rendered at build time, a logged-in child's progress comes on the client. */
export default async function AlemPage() {
  const tales = (await getAllTales()).map(({ slug, people, title }) => ({ slug, people, title }));
  return (
    <main className="mx-auto w-full max-w-[1080px] px-5 pb-20">
      <h1 className="mt-4 mb-2 font-tale text-[34px] font-bold text-ink">Ертегі әлемі</h1>
      <p className="m-0 mb-6 max-w-[720px] font-ui text-[18px] text-ink">
        Төрт халықтың ертегілері осында тұрады. Бір халықтың ертегісін оқыған сайын, оның мекені түске боялады.
      </p>
      <MenProvider>
        <AlemMap tales={tales} />
      </MenProvider>
      <p className="mt-10 font-ui text-[17px]">
        <Link
          href="/joba-turaly"
          className="inline-flex min-h-11 items-center rounded-[4px] px-3 py-2 font-bold text-ink underline decoration-gold underline-offset-4 hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Жоба туралы →
        </Link>
      </p>
    </main>
  );
}
