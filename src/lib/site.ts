import type { Metadata } from "next";

/** Site identity for metadata, robots and the sitemap (server-safe, no secrets). */

function siteUrl(): string {
  const fixed = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (fixed) return fixed.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel.replace(/\/+$/, "")}`;
  return "https://ertegi-sandygy.vercel.app";
}

export const SITE_URL = siteUrl();
export const SITE_NAME = "Ертегі сандығы";
export const SITE_DESCRIPTION =
  "Қазақ, өзбек, татар және қырғыз халық ертегілері 5–6-сынып оқушыларына: ертегіні оқы, кез келген сөзді басып, оны төрт тілде көр, ойында сөздерді жина.";

const MAX = 160;

/** «Title» — people tale. Opening lines…, cut at a word, at most 160 characters. */
export function taleDescription(title: string, peopleNameKk: string, opening: string): string {
  const head = `«${title}» — ${peopleNameKk.toLocaleLowerCase("kk")} халық ертегісі.`;
  const text = opening.replace(/\s+/g, " ").trim();
  if (!text) return head;
  const full = `${head} ${text}`;
  if (full.length <= MAX) return full;
  const cut = full.slice(0, MAX - 1);
  const atWord = cut.slice(0, cut.lastIndexOf(" "));
  return `${atWord.replace(/[\s,.;:—–-]+$/, "")}…`;
}

/** Metadata for pages behind a class or teacher login: kept out of search results. */
export const NO_INDEX = { index: false, follow: false } as const;

const HOME_TITLE = "Ертегі сандығы — төрт халықтың ертегілері";

/** Root layout metadata: base URL for relative links and images, the site card for search and sharing. */
export const ROOT_METADATA: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: HOME_TITLE,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: { type: "website", siteName: SITE_NAME, locale: "kk_KZ", title: HOME_TITLE, description: SITE_DESCRIPTION },
  twitter: { card: "summary_large_image" },
};
