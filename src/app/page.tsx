import type { Metadata } from "next";
import { Catalog } from "@/components/Catalog";
import { DalaHero } from "@/components/DalaHero";
import { ContinueReading, MenProvider } from "@/components/game/MenProvider";
import { getAllTales, warnIfNoTales } from "@/lib/content";

export const metadata: Metadata = { alternates: { canonical: "/" } };

/**
 * Static page: every summary is rendered at build time, the people filter works on the client.
 * A logged-in child's «Жалғастыру» and «✓ оқылды» come from /api/men on the client.
 */
export default async function Home() {
  const all = await getAllTales();
  warnIfNoTales(all.length);
  const titles = Object.fromEntries(all.map((t) => [t.slug, t.title]));

  return (
    <main className="pb-20">
      <MenProvider>
        <DalaHero />
        <ContinueReading titles={titles} className="mx-auto mt-6 mb-0 w-full max-w-[1080px] px-5" />
        <section
          id="ertegiler"
          aria-labelledby="ertegiler-title"
          className="mx-auto w-full max-w-[1080px] scroll-mt-4 px-5 pt-7"
        >
          <Catalog tales={all} />
        </section>
      </MenProvider>
    </main>
  );
}
