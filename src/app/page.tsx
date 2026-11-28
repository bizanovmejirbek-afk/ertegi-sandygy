import { Hero } from "@/components/Hero";
import { PeopleFilter } from "@/components/PeopleFilter";
import { TaleCover } from "@/components/TaleCover";
import { PEOPLES } from "@/content/peoples";
import { getAllTales } from "@/lib/content";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Home({ searchParams }: Props) {
  const { halyq } = await searchParams;
  const value = Array.isArray(halyq) ? halyq[0] : halyq;
  // Unknown values are ignored: show everything.
  const active = PEOPLES.find((p) => p === value) ?? null;
  const all = await getAllTales();
  const tales = active ? all.filter((t) => t.people === active) : all;

  return (
    <main className="pb-20">
      <Hero />
      <section
        id="ertegiler"
        aria-labelledby="ertegiler-title"
        className="mx-auto w-full max-w-[1080px] scroll-mt-4 px-5 pt-7"
      >
        <PeopleFilter active={active} />
        <h2 id="ertegiler-title" className="mt-7 mb-4 font-tale text-[26px] font-bold">
          Ертегілер
        </h2>
        {tales.length > 0 ? (
          <ul
            aria-labelledby="ertegiler-title"
            className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 sm:gap-[18px] lg:grid-cols-4"
          >
            {tales.map((t) => (
              <li key={t.slug}>
                <TaleCover tale={t} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">Бұл халықтың ертегілері әзірге жоқ.</p>
        )}
      </section>
    </main>
  );
}
