import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/**
 * Static public pages only (D104). Public showcase pages (/u/*) stay out of the
 * sitemap and noindex until indexing policy is decided (D095).
 */
const PUBLIC_PATHS = [
  "/",
  "/features",
  "/epub-reader",
  "/pdf-reader",
  "/privacy",
  "/terms",
  "/report",
  "/sign-in",
  "/sign-up",
] as const;

/** Pages written for search rank just below the home page (D130). */
const MARKETING = new Set<string>(["/features", "/epub-reader", "/pdf-reader"]);

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PATHS.map((path) => ({
    url: path === "/" ? `${siteUrl}/` : `${siteUrl}${path}`,
    changeFrequency: "monthly",
    priority: path === "/" ? 1 : MARKETING.has(path) ? 0.8 : 0.5,
  }));
}
