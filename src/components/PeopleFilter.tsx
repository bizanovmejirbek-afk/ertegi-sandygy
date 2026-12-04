import Link from "next/link";
import { PeopleSymbol } from "@/components/PeopleSymbol";
import { PEOPLES, PEOPLE_INFO } from "@/content/peoples";
import type { People } from "@/content/schema";

const chip =
  "inline-flex min-h-11 items-center gap-2 rounded-[4px] border-2 border-ink py-1.5 pr-3.5 pl-2 text-[14px] sm:pr-4 sm:text-[15px] font-extrabold transition-[transform,box-shadow,background-color] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus";
// The active chip is pressed in; the others stand on their shadow.
const on = "translate-x-[2px] translate-y-[2px] bg-ink text-paper shadow-[1px_1px_0_var(--color-ink)]";
const off =
  "bg-card text-ink shadow-[3px_3px_0_var(--color-ink)] hover:bg-paper-2 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_var(--color-ink)]";

/** Filter by people: plain links to `/?halyq=…` (they work without JS too). */
export function PeopleFilter({ active }: { active: People | null }) {
  return (
    <nav aria-label="Халық бойынша таңдау">
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0 sm:gap-2.5">
        <li>
          <Link
            href="/"
            scroll={false}
            aria-current={active === null ? "page" : undefined}
            className={`${chip} pl-3 ${active === null ? on : off}`}
          >
            <AllMark />
            Барлығы
          </Link>
        </li>
        {PEOPLES.map((p) => (
          <li key={p}>
            <Link
              href={`/?halyq=${p}`}
              scroll={false}
              aria-current={active === p ? "page" : undefined}
              className={`${chip} ${active === p ? on : off}`}
            >
              <span aria-hidden="true" className="inline-flex">
                <PeopleSymbol people={p} size={28} />
              </span>
              {PEOPLE_INFO[p].nameKk}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Four small diamonds in the people colours, for «Барлығы». */
function AllMark() {
  return (
    <svg viewBox="0 0 20 20" width={20} height={20} aria-hidden="true" className="shrink-0">
      {PEOPLES.map((p, i) => {
        const [x, y] = [
          [10, 4.5],
          [15.5, 10],
          [10, 15.5],
          [4.5, 10],
        ][i];
        return (
          <path
            key={p}
            d={`M${x} ${y - 3.6}l3.6 3.6-3.6 3.6-3.6-3.6Z`}
            fill={`var(--color-${p})`}
          />
        );
      })}
    </svg>
  );
}
