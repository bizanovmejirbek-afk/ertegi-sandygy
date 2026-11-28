import { PeopleSymbol } from "@/components/PeopleSymbol";
import { PEOPLES } from "@/content/peoples";

/**
 * Catalog hero. Phase 1 has no photo: a warm night-ink gradient with soft
 * glows in the people colours, the gold ornament and a gold inner frame.
 */
export function Hero() {
  return (
    <section className="mx-auto w-full max-w-[1080px] px-5">
      <div
        className="relative flex min-h-[300px] items-end overflow-hidden rounded-[22px] bg-[#2f2319] shadow-[0_18px_40px_-24px_rgba(43,33,24,.9)]"
        style={{
          backgroundImage: [
            "radial-gradient(70% 90% at 92% 8%, rgba(42,127,134,.45), transparent 60%)",
            "radial-gradient(60% 80% at 0% 0%, rgba(184,137,47,.32), transparent 62%)",
            "radial-gradient(55% 70% at 100% 100%, rgba(178,58,43,.30), transparent 62%)",
            "radial-gradient(50% 60% at 30% 110%, rgba(47,77,140,.35), transparent 65%)",
            "linear-gradient(160deg, #45331f 0%, #2b2118 70%)",
          ].join(", "),
        }}
      >
        <div aria-hidden="true" className="bg-ornament-hero absolute inset-0" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-2.5 rounded-2xl border border-[rgba(255,240,210,.35)]"
        />

        <div
          aria-hidden="true"
          className="absolute top-1/2 right-10 hidden -translate-y-1/2 grid-cols-2 gap-4 md:grid"
        >
          {PEOPLES.map((p) => (
            <span
              key={p}
              className="rounded-full p-1.5 ring-1 ring-[rgba(255,236,200,.35)] shadow-[0_10px_24px_-12px_rgba(0,0,0,.7)]"
            >
              <PeopleSymbol people={p} size={76} />
            </span>
          ))}
        </div>

        <div className="relative max-w-[620px] px-6 pt-16 pb-8 text-[#FFF8EC] sm:px-8 md:pr-0">
          <h1 className="m-0 mb-3 font-tale text-[30px] leading-[1.12] font-bold sm:text-[40px]">
            Төрт халық — бір ертегі әлемі
          </h1>
          <p className="m-0 mb-6 max-w-[520px] text-base leading-relaxed text-[#FFF8EC]/90 sm:text-[17px]">
            Қазақ, өзбек, татар және қырғыз ертегілерін оқы, сөздерін салыстыр, жасырын құпияларды
            тап.
          </p>
          <a
            href="#ertegiler"
            className="inline-flex min-h-12 items-center rounded-full bg-gold px-6 py-3 text-lg font-extrabold text-white shadow-[0_8px_18px_-10px_rgba(0,0,0,.8)] transition-colors hover:bg-[#a37624] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#FFF3DA]"
          >
            Оқуды бастау →
          </a>
        </div>
      </div>
    </section>
  );
}
