import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import { MusicToggle } from "./MusicToggle";
import { StudentBadge } from "./StudentBadge";

/** Site header: chest logo «Ертегі сандығы» on an ink-bordered paper label, the nav and the student badge (client, keeps pages static). */
export function Header() {
  return (
    <header className="mx-auto flex w-full max-w-[1080px] flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-3 sm:gap-x-5 sm:gap-y-2 sm:py-4 print:hidden">
      <Link
        href="/"
        className="flex min-h-11 items-center gap-2 rounded-[4px] border-2 border-ink bg-card py-1 pr-2.5 pl-1.5 font-tale text-[18px] sm:pr-3.5 sm:pl-2 sm:text-[21px] font-bold text-ink shadow-[3px_3px_0_var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_var(--color-ink)]"
      >
        <svg viewBox="0 0 40 40" width={30} height={30} className="size-6 sm:size-[30px]" aria-hidden="true">
          <rect x="4" y="12" width="32" height="22" rx="3" fill="#B8892F" />
          <rect x="4" y="8" width="32" height="8" rx="3" fill="#8C6420" />
          <path d="M14 22c0-3 3-4 6-4s6 1 6 4-3 4-6 4" fill="none" stroke="#FFF3DA" strokeWidth="2" />
          <circle cx="20" cy="12" r="2.5" fill="#FFF3DA" />
        </svg>
        <span>Ертегі сандығы</span>
      </Link>
      <div className="flex items-center gap-2 sm:order-3 sm:gap-3">
        <ThemeToggle />
        <MusicToggle />
      </div>
      {/* Phone: logo + toggles on row 1 (DOM order = tab order), the menu on row 2 as one line that scrolls
          sideways when a logged-in child's links do not fit. The padding keeps focus rings inside the scroller.
          From sm up: logo · menu · toggles on one row, as before. */}
      <nav
        aria-label="Негізгі мәзір"
        className="-mx-1.5 flex w-[calc(100%+0.75rem)] flex-nowrap items-center gap-x-1 overflow-x-auto p-1.5 font-ui text-base font-bold whitespace-nowrap text-muted [scrollbar-width:none] sm:order-2 sm:mx-0 sm:ml-auto sm:w-auto sm:flex-wrap sm:gap-x-5 sm:overflow-visible sm:p-0 [&::-webkit-scrollbar]:hidden [&>*]:shrink-0"
      >
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-[4px] px-2 py-2 decoration-gold sm:px-3 decoration-2 underline-offset-[6px] hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Ертегілер
        </Link>
        <Link
          href="/alem"
          className="inline-flex min-h-11 items-center rounded-[4px] px-2 py-2 decoration-gold sm:px-3 decoration-2 underline-offset-[6px] hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Ертегі әлемі
        </Link>
        <StudentBadge />
      </nav>
    </header>
  );
}
