import Link from "next/link";
import { OrnamentRule } from "./OrnamentRule";

/** Site footer: a quiet link for teachers, so children are not distracted by it in the main nav. */
export function Footer() {
  return (
    <footer className="mx-auto w-full max-w-[1080px] px-5 py-6 font-ui text-base font-bold text-muted print:hidden">
      <OrnamentRule className="mb-4 text-gold opacity-70" />
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Link
          href="/joba-turaly"
          className="inline-flex min-h-11 items-center rounded-[4px] px-3 py-2 decoration-gold decoration-2 underline-offset-[6px] hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Жоба туралы
        </Link>
        <Link
          href="/mugalim"
          className="inline-flex min-h-11 items-center rounded-[4px] px-3 py-2 decoration-gold decoration-2 underline-offset-[6px] hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Мұғалімге
        </Link>
      </div>
    </footer>
  );
}
