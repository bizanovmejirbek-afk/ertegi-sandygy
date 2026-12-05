import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/** Tales and the public pages are indexed; logins, the class area and the API are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/admin", "/mugalim", "/auth/", "/kiru", "/sandyq", "/synyp", "/test"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
