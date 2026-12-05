import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EndOfTale } from "@/components/game/EndOfTale";
import { GameProvider, type NextTale } from "@/components/game/GameProvider";
import { KnowCard } from "@/components/KnowCard";
import { OrnamentRule } from "@/components/OrnamentRule";
import { PeopleSymbol } from "@/components/PeopleSymbol";
import { TaleText } from "@/components/TaleText";
import { PEOPLE_INFO } from "@/content/peoples";
import { getAllTales, getGlossaryFor, getTale, type TaleSummary } from "@/lib/content";
import { taleDescription } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

// Every tale is generated at build time; any other slug is a 404.
export const dynamicParams = false;

export async function generateStaticParams() {
  return (await getAllTales()).map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tale = await getTale((await params).slug);
  if (!tale) return {};
  const first = tale.paragraphs[0];
  // The page language is Kazakh: open with the Kazakh line where the tale has one.
  const opening = first ? (first.kk ?? first.tokens.map((t) => t.t).join("")) : "";
  const description = taleDescription(tale.title, PEOPLE_INFO[tale.people].nameKk, opening);
  const url = `/ertegi/${tale.slug}`;
  return {
    title: `${tale.title} — Ертегі сандығы`,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      url,
      title: tale.title,
      description,
      siteName: "Ертегі сандығы",
      locale: "kk_KZ",
      ...(tale.cover?.src ? { images: [{ url: tale.cover.src, alt: tale.title }] } : {}),
    },
  };
}

/** Default «Келесі ертегі»: the twin, else the next tale of the catalog order (wrapping round). */
function nextTale(slug: string, twinOf: string | undefined, all: TaleSummary[]): NextTale | null {
  const twin = twinOf ? all.find((t) => t.slug === twinOf) : undefined;
  if (twin) return { slug: twin.slug, title: twin.title };
  const i = all.findIndex((t) => t.slug === slug);
  const n = all.length > 1 ? all[(i + 1) % all.length] : undefined;
  return n && n.slug !== slug ? { slug: n.slug, title: n.title } : null;
}

export default async function TalePage({ params }: Props) {
  const { slug } = await params;
  const tale = await getTale(slug);
  if (!tale) notFound();
  const glossary = await getGlossaryFor(tale);
  const { nameKk } = PEOPLE_INFO[tale.people];
  const hasKnow = tale.know.length > 0;
  const all = await getAllTales();
  const titles = new Map(all.map((t) => [t.slug, t.title]));
  const secrets = tale.secrets.filter((s) => titles.has(s.toSlug));
  const secretTargets = Object.fromEntries(secrets.map((s) => [s.toSlug, titles.get(s.toSlug)!]));

  // Static page; the game layer (markers, end of tale) is client-only and renders nothing logged out.
  return (
    <main className="mx-auto w-full max-w-[1080px] px-3 pt-2 pb-20 sm:px-5">
      <div
        className={
          hasKnow
            ? "grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start lg:gap-6"
            : "mx-auto max-w-[780px]"
        }
      >
        <article className="rounded-[4px] border-2 border-ink bg-card px-5 pt-6 pb-7 shadow-[4px_4px_0_var(--color-ink)] sm:px-9 sm:pt-8 sm:pb-9">
          <header className="mb-6">
            <h1 className="m-0 font-tale text-[30px] leading-[1.15] font-bold sm:text-[36px]">{tale.title}</h1>
            <p className="m-0 mt-2 flex items-center gap-2 text-[15px] font-bold text-muted">
              <span aria-hidden="true" className="inline-flex">
                <PeopleSymbol people={tale.people} size={26} />
              </span>
              {nameKk} халық ертегісі
            </p>
            {/* Same rule as the cover: only a verified Kazakh title that differs from the title. */}
            {tale.titleKk && tale.titleKk !== tale.title && (
              <p className="m-0 mt-1.5 font-tale text-[17px] text-muted italic">{tale.titleKk}</p>
            )}
            {tale.warning && (
              <p className="m-0 mt-3">
                <span className="inline-block rounded-[3px] border-[1.5px] border-ink bg-paper px-2.5 py-1 text-[13px] font-bold text-ink">
                  {tale.warning}
                </span>
              </p>
            )}
            <OrnamentRule className="mt-5 text-gold" />
          </header>

          <GameProvider
            slug={tale.slug}
            secrets={secrets.map(({ id, toSlug }) => ({ id, toSlug }))}
            next={nextTale(tale.slug, tale.twinOf, all)}
            secretTargets={secretTargets}
          >
            <TaleText
              people={tale.people}
              paragraphs={tale.paragraphs}
              short={tale.short}
              units={tale.units}
              glossary={glossary}
              hidden={tale.hidden}
              secrets={secrets}
            />
            {/* No answer key in the static HTML: the server sends rightIndex once a question is answered. */}
            <EndOfTale quiz={tale.quiz.map(({ id, q, options }) => ({ id, q, options }))} />
          </GameProvider>

          {tale.collectorNote && <p className="mt-8 mb-0 text-[13px] text-muted">{tale.collectorNote}</p>}
        </article>

        {hasKnow && (
          <aside aria-labelledby="bilip-al" className="lg:sticky lg:top-4">
            <div className="rounded-[4px] border-2 border-ink bg-card p-4 shadow-[4px_4px_0_var(--color-ink)] sm:p-5">
              <h2 id="bilip-al" className="m-0 mb-3 font-tale text-[22px] font-bold">
                Біліп ал
              </h2>
              <div className="flex flex-col gap-5">
                {tale.know.map((k, i) => (
                  <KnowCard key={i} card={k} />
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </main>
  );
}
