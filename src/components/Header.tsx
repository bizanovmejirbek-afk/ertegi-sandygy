import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import { MusicToggle } from "./MusicToggle";
import { StudentBadge } from "./StudentBadge";

/** Site header: chest logo «Ертегі сандығы» on an ink-bordered paper label, the nav and the student badge (client, keeps pages static). */
export function Header() {
  return (
    <header className="mx-auto flex print:hidden w-full max-w-[1080px] flex-wrap items-center justify-between gap-4 px-5 py-4">
      <Link
        href="/"
        className="flex min-h-11 items-center gap-2 rounded-[4px] border-2 border-ink bg-card py-1 pr-3.5 pl-2 font-tale text-[21px] font-bold text-ink shadow-[3px_3px_0_var(--color-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_var(--color-ink)]"
      >
        <svg viewBox="0 0 40 40" width={30} height={30} aria-hidden="true">
          <rect x="4" y="12" width="32" height="22" rx="3" fill="#B8892F" />
          <rect x="4" y="8" width="32" height="8" rx="3" fill="#8C6420" />
          <path d="M14 22c0-3 3-4 6-4s6 1 6 4-3 4-6 4" fill="none" stroke="#FFF3DA" strokeWidth="2" />
          <circle cx="20" cy="12" r="2.5" fill="#FFF3DA" />
        </svg>
        <span>Ертегі сандығы</span>
      </Link>
      <nav aria-label="Негізгі мәзір" className="flex flex-wrap items-center gap-5 font-ui text-base font-bold text-muted">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-[4px] px-3 py-2 decoration-gold decoration-2 underline-offset-[6px] hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Ертегілер
        </Link>
        <Link
          href="/alem"
          className="inline-flex min-h-11 items-center rounded-[4px] px-3 py-2 decoration-gold decoration-2 underline-offset-[6px] hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Ертегі әлемі
        </Link>
        <StudentBadge />
        <ThemeToggle />
        <MusicToggle />
      </nav>
    </header>
  );
}
