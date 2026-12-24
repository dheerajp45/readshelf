import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/**
 * Static public pages only (D104). Public showcase pages (/u/*) stay out of the
 * sitemap and noindex until indexing policy is decided (D095).
 */
const PUBLIC_PATHS = ["/", "/privacy", "/terms", "/report", "/sign-in", "/sign-up"] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((path) => ({
    url: path === "/" ? `${siteUrl}/` : `${siteUrl}${path}`,
    changeFrequency: "monthly",
    priority: path === "/" ? 1 : 0.5,
  }));
}
