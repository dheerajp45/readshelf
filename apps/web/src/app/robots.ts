import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** Public pages may be crawled; signed-in app, reader and API paths may not. Showcase /u/* stays crawlable so its noindex tag is seen (D104). */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: [
        "/",
        "/features",
        "/epub-reader",
        "/pdf-reader",
        "/privacy",
        "/terms",
        "/report",
        "/sign-in",
        "/sign-up",
      ],
      disallow: ["/home", "/library", "/highlights", "/analytics", "/settings", "/read", "/api/"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
