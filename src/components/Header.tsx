import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import { MusicToggle } from "./MusicToggle";
import { StudentBadge } from "./StudentBadge";

/** Site header: chest logo «Ертегі сандығы», the nav and the student badge (client, keeps pages static). */
export function Header() {
  return (
    <header className="mx-auto flex print:hidden w-full max-w-[1080px] flex-wrap items-center justify-between gap-4 px-5 py-4">
      <Link
        href="/"
        className="flex min-h-11 items-center gap-2.5 rounded-md font-tale text-[22px] font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <svg viewBox="0 0 40 40" width={34} height={34} aria-hidden="true">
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
          className="inline-flex min-h-11 items-center rounded-full px-3 py-2 hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Ертегілер
        </Link>
        <Link
          href="/alem"
          className="inline-flex min-h-11 items-center rounded-full px-3 py-2 hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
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
