"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";

export type Me = { lastTale: { slug: string } | null; read: ReadonlySet<string> };

const MenContext = createContext<Me | null>(null);

/**
 * Home-page progress for a logged-in child: asks /api/men once on the client, so the page stays
 * static. Logged out, 503 or an error: the context stays null and its consumers render nothing.
 */
export function MenProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch("/api/men", { cache: "no-store" });
        if (!live || res.status !== 200) return;
        const b = (await res.json()) as {
          lastTale?: { slug?: unknown } | null;
          read?: unknown;
        };
        if (!live) return;
        const slug = b.lastTale && typeof b.lastTale.slug === "string" ? b.lastTale.slug : null;
        const read = Array.isArray(b.read) ? b.read.filter((s): s is string => typeof s === "string") : [];
        setMe({ lastTale: slug ? { slug } : null, read: new Set(read) });
      } catch {
        // No progress shown: the page works as before.
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  return <MenContext.Provider value={me}>{children}</MenContext.Provider>;
}

/** The logged-in child's progress; null when logged out, not loaded yet or on an error. */
export function useMen(): Me | null {
  return useContext(MenContext);
}

/** «Жалғастыру: {title} →» for the latest started, unfinished tale. */
export function ContinueReading({ titles, className }: { titles: Record<string, string>; className?: string }) {
  const me = useMen();
  const slug = me?.lastTale?.slug;
  if (!slug || !Object.hasOwn(titles, slug)) return null;
  return (
    <p className={className}>
      <Link
        href={`/ertegi/${slug}`}
        className="inline-flex min-h-11 items-center rounded-[4px] border-2 border-ink bg-gold-soft px-5 py-2 font-ui text-[17px] font-extrabold text-ink shadow-[4px_4px_0_var(--color-ink)] hover:bg-[color-mix(in_srgb,var(--color-gold)_45%,var(--color-card))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_var(--color-ink)]"
      >
        {`Жалғастыру: ${titles[slug]} →`}
      </Link>
    </p>
  );
}

/** «✓ оқылды» on the cover of a tale this child has read. */
export function ReadMark({ slug }: { slug: string }) {
  const me = useMen();
  if (!me?.read.has(slug)) return null;
  return <span className="rounded-[3px] border-[1.5px] border-ink bg-tt-soft px-1.5 py-px text-xs font-extrabold text-ink">✓ оқылды</span>;
}
