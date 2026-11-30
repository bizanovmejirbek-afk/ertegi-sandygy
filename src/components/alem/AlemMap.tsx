"use client";

import { useId, useState, type CSSProperties } from "react";
import Link from "next/link";
import { PeopleSymbol } from "@/components/PeopleSymbol";
import { useMen } from "@/components/game/MenProvider";
import { PEOPLES, PEOPLE_INFO } from "@/content/peoples";
import type { People } from "@/content/schema";
import { landProgress } from "./progress";
import { MAP_VIEW, REGIONS } from "./regions";

export const MAP_SRC = "/alem/karta.jpg";

export const LAND_NAMES: Record<People, string> = {
  kz: "Қазақ даласы",
  uz: "Өзбектің бақ-қалалары",
  tt: "Еділ бойы",
  kg: "Ала-Тоо",
};

/** Blur of a land's mask edge, in map units: lands fade into each other, no border lines. */
const EDGE_BLUR = 60;

type MapTale = { slug: string; people: People; title: string };

/**
 * «Ертегі әлемі»: one picture drawn grey, with each people's land coloured back in as the
 * logged-in child reads that people's tales (logged out: fully coloured). The four land buttons
 * are always in PEOPLES order; the picture itself is decorative.
 */
export function AlemMap({ tales }: { tales: ReadonlyArray<MapTale> }) {
  const me = useMen();
  const progress = landProgress(tales, me?.read ?? null);
  const [open, setOpen] = useState<People | null>(null);
  const uid = useId().replace(/:/g, "");

  return (
    <div>
      <div className="relative">
        <div className="overflow-hidden rounded-2xl border border-gold/40 shadow-[0_10px_24px_-14px_rgba(43,33,24,.6)]">
          <svg
            viewBox={`0 0 ${MAP_VIEW.w} ${MAP_VIEW.h}`}
            aria-hidden="true"
            className="block h-auto w-full"
          >
            <defs>
              <filter id={`${uid}-soft`} x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation={EDGE_BLUR} />
              </filter>
              {PEOPLES.map((p) => {
                const r = REGIONS[p];
                return (
                  <mask key={p} id={`${uid}-m-${p}`} maskUnits="userSpaceOnUse" x="0" y="0" width={MAP_VIEW.w} height={MAP_VIEW.h}>
                    <rect x={r.x} y={r.y} width={r.w} height={r.h} fill="white" filter={`url(#${uid}-soft)`} />
                  </mask>
                );
              })}
            </defs>
            <image
              href={MAP_SRC}
              width={MAP_VIEW.w}
              height={MAP_VIEW.h}
              preserveAspectRatio="xMidYMid slice"
              style={{ filter: "grayscale(1) sepia(.15)" }}
            />
            {PEOPLES.map((p) => (
              <image
                key={p}
                data-people={p}
                href={MAP_SRC}
                width={MAP_VIEW.w}
                height={MAP_VIEW.h}
                preserveAspectRatio="xMidYMid slice"
                mask={`url(#${uid}-m-${p})`}
                style={{ opacity: progress[p].share }}
                className="motion-safe:transition-opacity motion-safe:duration-700"
              />
            ))}
          </svg>
        </div>

        {/* One list: under the map on phones, over each land's centre from 640 px. */}
        <ul className="m-0 mt-4 grid list-none grid-cols-1 gap-3 p-0 min-[420px]:grid-cols-2 sm:pointer-events-none sm:absolute sm:inset-0 sm:mt-0 sm:block">
          {PEOPLES.map((p) => (
            <li
              key={p}
              className="sm:pointer-events-auto sm:absolute sm:top-(--y) sm:left-(--x) sm:-translate-x-1/2 sm:-translate-y-1/2"
              style={
                {
                  "--x": `${((REGIONS[p].x + REGIONS[p].w / 2) / MAP_VIEW.w) * 100}%`,
                  "--y": `${((REGIONS[p].y + REGIONS[p].h / 2) / MAP_VIEW.h) * 100}%`,
                } as CSSProperties
              }
            >
              <LandButton p={p} panelId={`${uid}-panel-${p}`} open={open} setOpen={setOpen} progress={me ? progress[p] : null} />
            </li>
          ))}
        </ul>
      </div>

      {open && <LandPanel p={open} id={`${uid}-panel-${open}`} tales={tales} read={me?.read ?? null} />}
    </div>
  );
}

function LandButton({
  p,
  panelId,
  open,
  setOpen,
  progress,
}: {
  p: People;
  panelId: string;
  open: People | null;
  setOpen: (p: People | null) => void;
  progress: { read: number; total: number } | null;
}) {
  const { nameKk, color } = PEOPLE_INFO[p];
  const expanded = open === p;
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls={panelId}
      onClick={() => setOpen(expanded ? null : p)}
      className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-2xl border-2 bg-paper/95 px-3 py-2 text-left font-ui text-ink shadow-md hover:bg-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus sm:w-auto"
      style={{ borderColor: expanded ? color : "transparent" }}
    >
      <span aria-hidden="true" className="contents">
        <PeopleSymbol people={p} size={40} />
      </span>
      <span className="flex flex-col">
        <span className="font-tale text-[18px] font-bold leading-tight">{LAND_NAMES[p]}</span>
        <span className="text-[14px] text-muted">{`${nameKk} ертегілері`}</span>
        {progress && progress.total > 0 && (
          <span className="text-[14px] font-bold" style={{ color }}>{`Оқылды: ${progress.read}/${progress.total}`}</span>
        )}
      </span>
    </button>
  );
}

function LandPanel({
  p,
  id,
  tales,
  read,
}: {
  p: People;
  id: string;
  tales: ReadonlyArray<MapTale>;
  read: ReadonlySet<string> | null;
}) {
  const mine = tales.filter((t) => t.people === p);
  return (
    <section
      id={id}
      aria-label={LAND_NAMES[p]}
      className="mt-5 rounded-2xl border border-gold/30 bg-paper p-5 font-ui"
    >
      <h2 className="m-0 font-tale text-[22px] font-bold text-ink">{`${LAND_NAMES[p]}: ${PEOPLE_INFO[p].nameKk} ертегілері`}</h2>
      {mine.length === 0 ? (
        <p className="m-0 mt-3 text-[17px] text-muted">Әзірге ертегі жоқ.</p>
      ) : (
        <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
          {mine.map((t) => (
            <li key={t.slug}>
              <Link
                href={`/ertegi/${t.slug}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 py-2 text-[18px] font-bold text-ink hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {read?.has(t.slug) && (
                  <>
                    <span aria-hidden="true">✓</span>
                    <span className="sr-only">оқылды:</span>
                  </>
                )}
                {t.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
