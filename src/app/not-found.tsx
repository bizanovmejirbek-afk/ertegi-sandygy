import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto w-full max-w-[680px] px-5 pt-16 pb-24 text-center">
      <h1 className="m-0 font-tale text-[30px] font-bold">Бұл бет табылмады</h1>
      <p className="mt-6">
        <Link
          href="/"
          className="inline-block rounded-full bg-gold px-5 py-3 font-extrabold text-white hover:bg-[#a37829]"
        >
          Ертегілерге оралу
        </Link>
      </p>
    </main>
  );
}
