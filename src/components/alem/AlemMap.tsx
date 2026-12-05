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
/** How far a land reaches past the picture's outer edge (> 3 × EDGE_BLUR): no grey rim. */
const PAD = 200;

/** A land's quarter with its outer sides pushed PAD past the picture; inner sides stay where they meet. */
function padded(r: { x: number; y: number; w: number; h: number }) {
  const x0 = r.x === 0 ? -PAD : r.x;
  const y0 = r.y === 0 ? -PAD : r.y;
  const x1 = r.x + r.w === MAP_VIEW.w ? MAP_VIEW.w + PAD : r.x + r.w;
  const y1 = r.y + r.h === MAP_VIEW.h ? MAP_VIEW.h + PAD : r.y + r.h;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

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
        <div className="overflow-hidden rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)]">
          <svg
            viewBox={`0 0 ${MAP_VIEW.w} ${MAP_VIEW.h}`}
            aria-hidden="true"
            className="alem-picture block h-auto w-full"
          >
            <defs>
              {/* Grey base: an SVG filter, because Safari ignores CSS filters inside SVG. */}
              <filter id={`${uid}-grey`} colorInterpolationFilters="sRGB">
                <feColorMatrix type="saturate" values="0" />
                <feColorMatrix
                  type="matrix"
                  values="0.95 0.05 0 0 0.03  0.05 0.9 0.05 0 0.01  0 0.05 0.85 0 -0.02  0 0 0 1 0"
                />
              </filter>
              <filter
                id={`${uid}-soft`}
                filterUnits="userSpaceOnUse"
                x={-PAD}
                y={-PAD}
                width={MAP_VIEW.w + 2 * PAD}
                height={MAP_VIEW.h + 2 * PAD}
              >
                <feGaussianBlur stdDeviation={EDGE_BLUR} />
              </filter>
              {/* One mask: the lands tile the picture exactly (outer sides pushed past its edge), so after
                  one shared blur their shares add up — every land read gives a mask of 1 everywhere. */}
              <mask id={`${uid}-lands`} maskUnits="userSpaceOnUse" x={-PAD} y={-PAD} width={MAP_VIEW.w + 2 * PAD} height={MAP_VIEW.h + 2 * PAD}>
                <g filter={`url(#${uid}-soft)`}>
                  {PEOPLES.map((p) => {
                    const r = padded(REGIONS[p]);
                    return (
                      <rect
                        key={p}
                        data-people={p}
                        x={r.x}
                        y={r.y}
                        width={r.w}
                        height={r.h}
                        fill="white"
                        fillOpacity={progress[p].share}
                        className="motion-safe:transition-[fill-opacity] motion-safe:duration-700"
                      />
                    );
                  })}
                </g>
              </mask>
            </defs>
            <image
              href={MAP_SRC}
              width={MAP_VIEW.w}
              height={MAP_VIEW.h}
              preserveAspectRatio="xMidYMid slice"
              filter={`url(#${uid}-grey)`}
            />
            <image
              href={MAP_SRC}
              width={MAP_VIEW.w}
              height={MAP_VIEW.h}
              preserveAspectRatio="xMidYMid slice"
              mask={`url(#${uid}-lands)`}
            />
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
  const { nameKk } = PEOPLE_INFO[p];
  const expanded = open === p;
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-controls={panelId}
      onClick={() => setOpen(expanded ? null : p)}
      className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-[4px] border-2 border-ink bg-card px-3 py-2 text-left font-ui text-ink shadow-[3px_3px_0_var(--color-ink)] hover:bg-paper-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_var(--color-ink)] sm:w-auto"
      style={expanded ? { backgroundColor: `var(--color-${p}-soft)` } : undefined}
    >
      <span aria-hidden="true" className="contents">
        <PeopleSymbol people={p} size={40} />
      </span>
      <span className="flex flex-col">
        <span className="font-tale text-[18px] font-bold leading-tight">{LAND_NAMES[p]}</span>
        <span className="text-[14px] text-muted">{`${nameKk} ертегілері`}</span>
        {progress && progress.total > 0 && (
          <span className="text-[14px] font-bold text-ink">{`Оқылды: ${progress.read}/${progress.total}`}</span>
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
      className="mt-5 rounded-[4px] border-2 border-ink bg-card p-5 font-ui shadow-[4px_4px_0_var(--color-ink)]"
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
                className="inline-flex min-h-11 items-center gap-2 rounded-[4px] px-3 py-2 text-[18px] font-bold text-ink hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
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
