import Link from "next/link";
import { PeopleSymbol } from "@/components/PeopleSymbol";
import { ReadMark } from "@/components/game/MenProvider";
import { PEOPLE_INFO } from "@/content/peoples";
import type { TaleSummary } from "@/lib/content";

/** Each picture is pasted in at a slightly different angle, so the shelf does not look machine-made. */
const TILT = ["-rotate-[0.8deg]", "rotate-[0.6deg]", "rotate-0", "rotate-[1deg]", "-rotate-[0.5deg]"];

/**
 * A storybook card; the whole card links to the tale. The picture sits in an ink frame,
 * the title (Literata) and its Kazakh translation go under it, on paper — no overlay.
 * Without `cover.src` the frame shows the people emblem on a soft tint of the people colour.
 * `feature` (the first tale of the shelf) is twice as wide and lays the text beside the picture.
 */
export function TaleCover({
  tale,
  eager = false,
  feature = false,
  index = 0,
}: {
  tale: TaleSummary;
  eager?: boolean;
  feature?: boolean;
  index?: number;
}) {
  const { nameKk } = PEOPLE_INFO[tale.people];
  const photo = tale.cover?.src;
  const showKk = tale.titleKk && tale.titleKk !== tale.title;

  return (
    <Link
      href={`/ertegi/${tale.slug}`}
      className={`group flex h-full gap-3 rounded-[4px] border-2 border-ink bg-card p-2.5 text-ink shadow-[4px_4px_0_var(--color-ink)] transition-[transform,box-shadow] duration-150 hover:shadow-[6px_6px_0_var(--color-ink)] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)] motion-safe:hover:-translate-x-px motion-safe:hover:-translate-y-px ${
        feature ? "flex-row items-stretch sm:p-3.5" : "flex-col"
      }`}
    >
      <div
        className={`relative shrink-0 overflow-hidden rounded-[2px] border-2 border-ink transition-transform duration-200 group-hover:rotate-0 ${
          TILT[index % TILT.length]
        } ${feature ? "aspect-[3/4] w-[46%] sm:w-[48%]" : "aspect-[3/4] w-full"}`}
        style={{ backgroundColor: `var(--color-${tale.people}-soft, var(--color-paper-2))` }}
      >
        {photo ? (
          <img
            src={photo}
            alt=""
            loading={eager ? "eager" : "lazy"}
            className="absolute inset-0 h-full w-full object-cover [filter:sepia(.12)_saturate(.95)]"
          />
        ) : (
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center [&>svg]:h-auto [&>svg]:w-[58%]"
          >
            <PeopleSymbol people={tale.people} size={112} />
          </span>
        )}
        <div className="absolute inset-x-1.5 top-1.5 flex flex-wrap items-start gap-1">
          <span
            className="rounded-[3px] border-[1.5px] border-l-[6px] border-ink bg-card px-1.5 py-px text-xs font-extrabold text-ink"
            style={{ borderLeftColor: `var(--color-${tale.people})` }}
          >
            {nameKk}
          </span>
          {tale.twinOf && (
            <span className="rounded-[3px] border-[1.5px] border-ink bg-card px-1.5 py-px text-xs font-extrabold text-ink">
              егізі бар
            </span>
          )}
          {/* Only inside the home page's MenProvider, for a logged-in child who read this tale. */}
          <ReadMark slug={tale.slug} />
        </div>
      </div>

      <div className={`flex min-w-0 flex-1 flex-col ${feature ? "justify-end py-1 sm:py-3" : "pt-1"}`}>
        {tale.warning && (
          <span className="mb-1.5 self-start rounded-[3px] border border-ink/40 bg-paper px-1.5 py-0.5 text-xs leading-snug font-bold text-ink">
            {tale.warning}
          </span>
        )}
        <h3
          className={`m-0 font-tale leading-[1.15] font-bold text-ink ${
            feature ? "text-[20px] sm:text-[30px]" : "text-[17px] sm:text-[19px]"
          }`}
        >
          {tale.title}
        </h3>
        {showKk && (
          <p className={`m-0 mt-0.5 font-tale leading-snug text-muted italic ${feature ? "text-[15px] sm:text-[18px]" : "text-[13px]"}`}>
            {tale.titleKk}
          </p>
        )}
        {/* Hidden objects are not shown in phase 1, so their count is not either. */}
        <p className={`m-0 pt-2 text-xs font-bold text-muted ${feature ? "sm:pt-4 sm:text-sm" : "mt-auto"}`}>{tale.readingMinutes} мин</p>
      </div>
    </Link>
  );
}
