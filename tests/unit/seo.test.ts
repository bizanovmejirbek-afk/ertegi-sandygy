import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { generateMetadata as taleMetadata } from "@/app/ertegi/[slug]/page";
import { metadata as kiruMetadata } from "@/app/kiru/page";
import { metadata as sandyqMetadata } from "@/app/sandyq/page";
import { metadata as synypMetadata } from "@/app/synyp/page";
import { metadata as testMetadata } from "@/app/test/page";
import { metadata as mugalimMetadata } from "@/app/mugalim/layout";
import { ROOT_METADATA as rootMetadata, SITE_URL, taleDescription } from "@/lib/site";

describe("SEO", () => {
  it("robots allows the site, keeps private areas out, and points to the sitemap", () => {
    const r = robots();
    const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rule.allow).toBe("/");
    for (const p of ["/api/", "/admin", "/mugalim", "/auth/", "/kiru", "/sandyq", "/synyp", "/test"]) {
      expect(rule.disallow).toContain(p);
    }
    expect(r.sitemap).toBe(`${SITE_URL}/sitemap.xml`);
  });

  it("the sitemap lists the public pages and every tale, with absolute URLs", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    expect(urls).toEqual(expect.arrayContaining([`${SITE_URL}/`, `${SITE_URL}/alem`, `${SITE_URL}/joba-turaly`]));
    expect(urls.filter((u) => u.includes("/ertegi/")).length).toBeGreaterThan(0);
    expect(urls.some((u) => /kiru|mugalim|sandyq|synyp|admin|\/test$/.test(u))).toBe(false);
  });

  it("the root has a base URL, a description, Open Graph and a Twitter card", () => {
    expect(String(rootMetadata.metadataBase)).toBe(`${SITE_URL}/`);
    expect(rootMetadata.description?.length).toBeGreaterThan(50);
    expect(rootMetadata.openGraph).toMatchObject({ siteName: "Ертегі сандығы", locale: "kk_KZ", type: "website" });
    expect(rootMetadata.twitter).toMatchObject({ card: "summary_large_image" });
  });

  it("login, class and test pages are not indexed", () => {
    for (const m of [kiruMetadata, sandyqMetadata, synypMetadata, testMetadata, mugalimMetadata]) {
      expect(m.robots).toMatchObject({ index: false });
    }
  });

  it("a tale page has its own description, canonical URL and cover image", async () => {
    const urls = (await sitemap()).map((e) => e.url).filter((u) => u.includes("/ertegi/"));
    const slug = urls[0].split("/ertegi/")[1];
    const m = await taleMetadata({ params: Promise.resolve({ slug }) });
    expect(m.description?.length).toBeGreaterThan(40);
    expect(m.description!.length).toBeLessThanOrEqual(160);
    expect(m.alternates?.canonical).toBe(`/ertegi/${slug}`);
    expect(m.openGraph).toMatchObject({ type: "article", url: `/ertegi/${slug}` });
  });

  it("taleDescription cuts at a word and stays within 160 characters", () => {
    const d = taleDescription("Ұр, Тоқпақ!", "Қазақ", "сөз ".repeat(100));
    expect(d.startsWith("«Ұр, Тоқпақ!» — қазақ халық ертегісі.")).toBe(true);
    expect(d.length).toBeLessThanOrEqual(160);
    expect(d.endsWith("…")).toBe(true);
  });
});

describe("home poster preload", async () => {
  const { HOME_POSTER_PRELOAD_SCRIPT } = await import("@/lib/theme-script");
  function run(pathname: string, theme: string) {
    const links: Record<string, string>[] = [];
    const document = {
      documentElement: { dataset: { theme } },
      createElement: () => {
        const el: Record<string, string> & { setAttribute?: (k: string, v: string) => void } = {};
        el.setAttribute = (k, v) => void (el[k] = v);
        return el;
      },
      head: { appendChild: (l: Record<string, string>) => links.push(l) },
    };
    new Function("document", "location", HOME_POSTER_PRELOAD_SCRIPT)(document, { pathname });
    return links;
  }
  it("preloads the poster of the applied theme, on the home page only", () => {
    expect(run("/", "day")).toMatchObject([{ rel: "preload", as: "image", href: "/dala/kunduz.jpg", fetchpriority: "high" }]);
    expect(run("/", "night")).toMatchObject([{ href: "/dala/tun.jpg" }]);
    expect(run("/alem", "day")).toEqual([]);
  });
});
