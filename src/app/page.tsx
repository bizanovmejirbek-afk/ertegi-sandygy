import { Catalog } from "@/components/Catalog";
import { Hero } from "@/components/Hero";
import { getAllTales, warnIfNoTales } from "@/lib/content";

/** Static page: every summary is rendered at build time, the people filter works on the client. */
export default async function Home() {
  const all = await getAllTales();
  warnIfNoTales(all.length);

  return (
    <main className="pb-20">
      <Hero />
      <section
        id="ertegiler"
        aria-labelledby="ertegiler-title"
        className="mx-auto w-full max-w-[1080px] scroll-mt-4 px-5 pt-7"
      >
        <Catalog tales={all} />
      </section>
    </main>
  );
}
