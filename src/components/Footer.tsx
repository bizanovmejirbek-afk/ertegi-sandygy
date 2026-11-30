import Link from "next/link";

/** Site footer: a quiet link for teachers, so children are not distracted by it in the main nav. */
export function Footer() {
  return (
    <footer className="mx-auto flex print:hidden w-full max-w-[1080px] flex-wrap items-center justify-center gap-4 px-5 py-6 font-ui text-base font-bold text-muted">
      <Link
        href="/joba-turaly"
        className="inline-flex min-h-11 items-center rounded-full px-3 py-2 hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        Жоба туралы
      </Link>
      <Link
        href="/mugalim"
        className="inline-flex min-h-11 items-center rounded-full px-3 py-2 hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        Мұғалімге
      </Link>
    </footer>
  );
}
