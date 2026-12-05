import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-[680px] px-5 pt-16 pb-24 text-center">
      <h1 className="m-0 font-tale text-[30px] font-bold">Бұл бет табылмады</h1>
      <p className="mt-6">
        <Link
          href="/"
          className="inline-block rounded-[4px] border-2 border-ink shadow-[4px_4px_0_var(--color-ink)] bg-ink px-5 py-3 font-extrabold text-paper hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)]"
        >
          Ертегілерге оралу
        </Link>
      </p>
    </main>
  );
}
