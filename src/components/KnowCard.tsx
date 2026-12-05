import type { KnowCard as KnowCardData } from "@/content/schema";

/** One «Біліп ал» card: a real photo, one Kazakh sentence and the photo credit. */
export function KnowCard({ card }: { card: KnowCardData }) {
  return (
    <figure className="m-0">
      {/* Plain <img>: local files from public/know, no image optimisation needed. */}
      <img
        src={card.image}
        alt=""
        width={640}
        height={400}
        loading="lazy"
        className="block h-auto w-full rounded-[2px] border-2 border-ink object-cover [filter:sepia(.12)]"
      />
      <figcaption className="mt-2.5">
        <p className="m-0 font-tale text-[18px] leading-snug">{card.textKk}</p>
        <p className="m-0 mt-1.5 text-xs text-muted">Фото: {card.credit}</p>
      </figcaption>
    </figure>
  );
}
