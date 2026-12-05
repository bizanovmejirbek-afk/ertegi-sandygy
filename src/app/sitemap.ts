import type { MetadataRoute } from "next";
import { getAllTales } from "@/lib/content";
import { SITE_URL } from "@/lib/site";

/** Public pages and every tale. Built at deploy time, so it follows the content. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const tales = await getAllTales();
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/alem`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/joba-turaly`, changeFrequency: "monthly", priority: 0.5 },
    ...tales.map((t) => ({
      url: `${SITE_URL}/ertegi/${t.slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
      ...(t.cover?.src ? { images: [`${SITE_URL}${t.cover.src}`] } : {}),
    })),
  ];
}
