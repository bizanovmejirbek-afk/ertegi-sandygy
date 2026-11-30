import Link from "next/link";
import { PeopleSymbol } from "@/components/PeopleSymbol";
import { ReadMark } from "@/components/game/MenProvider";
import { PEOPLE_INFO } from "@/content/peoples";
import type { TaleSummary } from "@/lib/content";

/**
 * A 2:3 storybook cover; the whole card links to the tale.
 * Without `cover.src` (all of phase 1) it draws a placeholder: paper-2,
 * a people-tinted glow with the gold ornament and a large PeopleSymbol.
 */
export function TaleCover({ tale, eager = false }: { tale: TaleSummary; eager?: boolean }) {
  const { nameKk, color } = PEOPLE_INFO[tale.people];
  const photo = tale.cover?.src;
  const showKk = tale.titleKk && tale.titleKk !== tale.title;

  return (
    <Link
      href={`/ertegi/${tale.slug}`}
      className={`group relative flex aspect-[2/3] flex-col overflow-hidden rounded-[14px] shadow-[0_10px_24px_-14px_rgba(43,33,24,.6)] transition-[transform,box-shadow] duration-200 hover:shadow-[0_16px_30px_-14px_rgba(43,33,24,.7)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus motion-safe:hover:-translate-y-1 ${
        photo ? "bg-[#3a2c20]" : "bg-paper-2"
      }`}
    >
      {photo ? (
        <>
          <img
            src={photo}
            alt=""
            loading={eager ? "eager" : "lazy"}
            className="absolute inset-0 h-full w-full object-cover [filter:sepia(.18)_saturate(.92)_contrast(1.02)]"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(180deg,rgba(20,14,8,0)_45%,rgba(20,14,8,.85))]"
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ backgroundImage: `linear-gradient(180deg, ${color}1f 0%, transparent 55%)` }}
        />
      )}

      {/* gold inner frame */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-[7px] z-10 rounded-[9px] border ${
          photo ? "border-[rgba(255,236,200,.45)]" : "border-gold/55"
        }`}
      />

      <div className="relative z-20 flex flex-wrap items-start justify-between gap-1 px-3 pt-3">
        <span
          className="rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white"
          style={{ backgroundColor: color }}
        >
          {nameKk}
        </span>
        {tale.twinOf && (
          <span className="rounded-full bg-[rgba(255,248,236,.92)] px-2 py-0.5 text-xs font-extrabold text-ink shadow-[0_1px_0_rgba(184,137,47,.35)]">
            <span aria-hidden="true">👯</span> егізі бар
          </span>
        )}
        {/* Only inside the home page's MenProvider, for a logged-in child who read this tale. */}
        <ReadMark slug={tale.slug} />
      </div>

      <div className="relative z-20 flex min-h-0 flex-1 items-center justify-center px-4 py-2">
        {!photo && (
          // Storybook arch «window» in the people colour with the gold ornament.
          // Height-driven so it shrinks as a whole when chips or long titles take room.
          <div
            aria-hidden="true"
            className="relative flex aspect-[4/5] h-full max-h-[190px] max-w-full items-center justify-center overflow-hidden rounded-t-full rounded-b-[10px] border border-gold/50 shadow-[inset_0_0_0_3px_rgba(246,239,227,.55)]"
            style={{
              backgroundImage: `radial-gradient(70% 55% at 50% 48%, ${color}40, transparent 75%), linear-gradient(180deg, ${color}38, ${color}14)`,
            }}
          >
            <div className="bg-ornament-cover absolute inset-0" />
            <span className="relative block w-[66%] drop-shadow-[0_6px_10px_rgba(43,33,24,.22)] transition-transform duration-300 motion-safe:group-hover:scale-105 [&>svg]:h-auto [&>svg]:w-full">
              <PeopleSymbol people={tale.people} size={112} />
            </span>
          </div>
        )}
      </div>

      <div className="relative z-20 px-3.5 pb-3">
        {!photo && <GoldRule />}
        {tale.warning && (
          <span
            className={`mb-1.5 inline-block rounded-full px-2 py-0.5 text-xs leading-snug font-bold ${
              photo ? "bg-[rgba(255,248,236,.92)] text-ink" : "border border-gold/40 bg-paper/90 text-ink"
            }`}
          >
            {tale.warning}
          </span>
        )}
        <h3
          className={`m-0 font-tale text-[17px] leading-[1.15] font-bold sm:text-[19px] ${
            photo ? "text-[#FFF8EC]" : "text-ink"
          }`}
        >
          {tale.title}
        </h3>
        {showKk && (
          <p
            className={`m-0 mt-0.5 font-tale text-[13px] leading-snug italic ${
              photo ? "text-[#F0E2C8]" : "text-muted"
            }`}
          >
            {tale.titleKk}
          </p>
        )}
        {/* Hidden objects are not shown in phase 1, so their count is not either. */}
        <div
          className={`mt-2 flex justify-between gap-2 text-xs font-bold ${
            photo ? "text-[#F0E2C8]" : "text-muted"
          }`}
        >
          <span>
            <span aria-hidden="true">⏱</span> {tale.readingMinutes} мин
          </span>
        </div>
      </div>
    </Link>
  );
}

/** Small gold divider: line · diamond · line. */
function GoldRule() {
  return (
    <svg
      viewBox="0 0 80 8"
      aria-hidden="true"
      className="mx-auto mb-2 block h-2 w-16 text-gold"
      fill="currentColor"
    >
      <path d="M0 3.6h31v.8H0zM49 3.6h31v.8H49z" opacity=".7" />
      <path d="M40 .5 43.5 4 40 7.5 36.5 4Z" />
      <circle cx="33.5" cy="4" r="1" />
      <circle cx="46.5" cy="4" r="1" />
    </svg>
  );
}
