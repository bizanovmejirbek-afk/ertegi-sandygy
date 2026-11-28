import type { ReactNode } from "react";
import type { People } from "@/content/schema";
import { PEOPLE_INFO } from "@/content/peoples";

/**
 * People emblems (no flags). All four share one viewBox and one frame:
 * a disc in the people's colour, a gold ring with four small diamonds,
 * a cream animal silhouette above and a gold ornament motif below.
 */
const VIEWBOX = "0 0 64 64";
const GOLD = "#B8892F";
const CREAM = "#FBF4E6";

type Art = (color: string) => ReactNode;

const line = {
  fill: "none",
  stroke: GOLD,
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const ART: Record<People, Art> = {
  // Қазақ: бүркіт (displayed golden eagle) + қошқар мүйіз
  kz: (c) => (
    <>
      <g fill={CREAM}>
        <path d="M28.5 21.5C23 17.5 17.5 13.5 11.5 10.5c.2 3.6 1.2 6.4 3.2 8.6l-2 .9c1.9 3 4.2 5 6.6 6.2l-1.4 1.2c2.9 2 6 3 9.6 3.1Z" />
        <path d="M35.5 21.5c5.5-4 11-8 17-11-.2 3.6-1.2 6.4-3.2 8.6l2 .9c-1.9 3-4.2 5-6.6 6.2l1.4 1.2c-2.9 2-6 3-9.6 3.1Z" />
        <path d="M32 17.5c3.4 0 4.9 4.3 4.9 9.6 0 4.6-1.5 8.2-2.7 10.4l4 4.8-6.2-1.7-6.2 1.7 4-4.8c-1.2-2.2-2.7-5.8-2.7-10.4 0-5.3 1.5-9.6 4.9-9.6Z" />
        <path d="M32 10.5c2.3 0 3.6 1.7 3.6 3.8 0 2.1-1.5 3.7-3.6 3.7-1.3 0-2.2-.6-2.8-1.4l-2.9.4 1.6-1.4-.6-1.1 1.3-.3c.5-2.2 1.8-3.7 3.4-3.7Z" />
      </g>
      <circle cx="31.4" cy="13.6" r=".9" fill={c} />
      <g {...line}>
        <path d="M32 55v-6" />
        <path d="M32 49c-1.6-3.6-7.4-4.9-8.6-1.2-.8 2.6 2.4 3.9 3.5 1.7" />
        <path d="M32 49c1.6-3.6 7.4-4.9 8.6-1.2.8 2.6-2.4 3.9-3.5 1.7" />
      </g>
    </>
  ),

  // Өзбек: Хумо құсы (never lands, so no legs) + анар мен ислими
  uz: (c) => (
    <>
      <g fill={CREAM}>
        <path d="M27 25.5c.8-6.6 4.8-12.4 12.5-15.5-1.6 2.4-1.6 4.4-2.8 6 2.6-.8 5.2-1.3 7.8-1.4-1.8 3.2-4 5.3-6.6 6.6 2 .1 4 0 6-.6-2.8 3.6-6.6 5-11 5.3Z" />
        <path d="M20.2 17.2c2.2-1.6 5.1-1 5.4 1.8.3 2.4-.8 3.8.4 6 2.4-1.9 7-2.3 11-.6 3.2 1.4 5.3 3.8 6.4 6.3-4.2 2.4-9 4.1-14 3.7-4.2-.4-7.4-3.2-7.5-7.6-.1-2.6.6-4.3-.5-5.4l-3.9.5 2.7-2.1Z" />
      </g>
      <g fill="none" stroke={CREAM} strokeWidth={2} strokeLinecap="round">
        <path d="M42 30.5c4.8-.4 8.8 2.2 9 6.2.2 3-2.8 4.2-4 2.2" />
        <path d="M40.5 32.5c3.6 2.4 5.2 6.2 3.6 9.2-1 1.8-3.4 1.4-3-.4" />
        <path d="M43 29.2c4-2 8.6-2.4 11 .4 1.6 1.8.2 4.2-1.6 3" />
        <path d="M21.6 16.4c-1-2.6-.4-4.8 1.6-6" strokeWidth={1.3} />
        <path d="M23.6 16.4c.4-2.4 2.2-3.8 4.2-4" strokeWidth={1.3} />
      </g>
      <circle cx="21.8" cy="18.6" r=".85" fill={c} />
      <circle cx="32" cy="50.2" r="3.8" fill={GOLD} />
      <path d="M29.6 47.2l.6-2.2 1.8 1.4 1.8-1.4.6 2.2Z" fill={GOLD} />
      <g {...line}>
        <path d="M28 51c-3.2.4-5.6-1.2-5.6-3.6 0-1.8 2.2-2.4 2.8-.8" />
        <path d="M36 51c3.2.4 5.6-1.2 5.6-3.6 0-1.8-2.2-2.4-2.8-.8" />
        <path d="M32 54.2V56" />
      </g>
    </>
  ),

  // Татар: Ақ барс (snow leopard, long thick tail) + қызғалдақ кестесі
  tt: (c) => (
    <>
      <path
        fill={CREAM}
        d="M12.4 24.6c-.4-1.4.6-2.2 1.6-2.6.4-2.8 2.2-4.6 4.8-4.8l.8-1.8 1.4 1.8c1.6.2 2.8.8 3.8 1.8 3 1.6 7 2.2 11.6 2.2 4 0 7 1.2 8.6 4.2 1.4 2.8 2.8 5.2 4.8 5 2.4-.2 2.6-4.4 1.4-7.8-1.2-3.4-.4-6.6 2.6-7.4-1.6 2.4-.6 4.4.4 6.6 2 4.6.8 11.8-4.4 12-2.2.1-3.8-1-4.8-2.2l.6 7.8h-2.8l-1.2-6.4c-1.4.6-2.8 1-4.2 1.2l-.2 5.2h-2.6l-.8-5c-2.4 0-4.6-.4-6.4-1.2l-1.6 6.2h-2.7l.8-7.2c-.8-.8-1.4-1.8-1.9-2.8l-.9 10h-2.7l.3-11.2c-1.4-.6-2.8-1.6-3.8-2.4-1.4.2-2.4-.4-2.6-1Z"
      />
      <circle cx="16.6" cy="20.6" r=".85" fill={c} />
      <g fill="none" stroke={c} strokeWidth={0.9}>
        <circle cx="28" cy="25.6" r="1.3" />
        <circle cx="34" cy="27.4" r="1.3" />
        <circle cx="39.6" cy="25.4" r="1.3" />
        <circle cx="30.6" cy="30.6" r="1.1" />
        <circle cx="37.4" cy="31.4" r="1.1" />
      </g>
      <path d="M28.6 44.6c0 4.4 1.4 6.4 3.4 6.4s3.4-2 3.4-6.4l-1.7 1.9L32 44l-1.7 2.5Z" fill={GOLD} />
      <g {...line}>
        <path d="M32 51v4.4" />
        <path d="M32 54.6c-3.2 0-5.6-2-6.2-4.8 2.6.4 4.8 1.8 6.2 4.8" />
        <path d="M32 54.6c3.2 0 5.6-2 6.2-4.8-2.6.4-4.8 1.8-6.2 4.8" />
      </g>
    </>
  ),

  // Қырғыз: Ақ шумқар (perched white falcon) + түндүк
  kg: (c) => (
    <>
      <path
        fill={CREAM}
        d="M25 14.6C25.6 13.6 26 12.4 26.8 11.4 27.8 10 29.6 9.2 31.6 9.2 34.6 9.2 36.6 11.2 36.6 13.8 36.6 15.2 36.2 16.4 35.6 17.2 39.6 19.4 42 23.8 41.8 29 41.6 32.6 40.8 35.6 40.6 38L42.6 43.6H38.2L36.6 39.6C35 40.4 33.4 40.6 31.8 40.2 26.6 38.8 23.6 34.4 23.6 28.6 23.6 24 25.4 20.6 28.4 18.6 27.6 18 27 17.2 26.8 16.2 26.2 16 25.6 15.6 25 14.6Z"
      />
      <circle cx="30.6" cy="12.8" r=".9" fill={c} />
      <g fill="none" stroke={c} strokeWidth={1.1} strokeLinecap="round">
        <path d="M29.6 14.4c-.6 1.4-.4 3 .6 4.2" strokeWidth={1.4} />
        <path d="M35 20c4 4.4 5 12 3 19.6" />
        <path d="M33.4 25.6c1.8 4 2.2 8.4 1.4 12" />
      </g>
      <path d="M30.4 40v2.6M33.6 40.2v2.4" stroke={CREAM} strokeWidth={1.6} strokeLinecap="round" />
      <g {...line}>
        <circle cx="32" cy="50" r="5.5" />
        <path d="M30 44.9v10.2M34 44.9v10.2M26.9 48h10.2M26.9 52h10.2" strokeWidth={1.2} />
      </g>
    </>
  ),
};

export function PeopleSymbol({ people, size = 48 }: { people: People; size?: number }) {
  const { nameKk, color } = PEOPLE_INFO[people];
  return (
    <svg
      viewBox={VIEWBOX}
      width={size}
      height={size}
      role="img"
      aria-label={`${nameKk} халқы`}
      className="inline-block shrink-0"
    >
      <circle cx="32" cy="32" r="31" fill={color} />
      <circle cx="32" cy="32" r="28.2" fill="none" stroke={GOLD} strokeWidth={1.3} />
      <path
        d="M32 1.8l2 2.2-2 2.2-2-2.2ZM32 57.8l2 2.2-2 2.2-2-2.2ZM1.8 32l2.2-2 2.2 2-2.2 2ZM57.8 32l2.2-2 2.2 2-2.2 2Z"
        fill={GOLD}
      />
      {ART[people](color)}
    </svg>
  );
}
