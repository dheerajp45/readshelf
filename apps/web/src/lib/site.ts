import type { Metadata } from "next";

export const SITE_NAME = "Readshelf";

/** Root layout description copy — reused for pages without their own description (D104). */
export const SITE_DESCRIPTION =
  "Keep your books, notes, and reading progress together. Read on your devices and pick up where you left off.";

function normalizeSiteUrl(value: string | undefined): string {
  const raw = value?.trim() || "http://localhost:3000";
  try {
    return new URL(raw).origin;
  } catch {
    return "http://localhost:3000";
  }
}

/** Public origin for canonical URLs, sitemap, and robots—reuses the existing NEXT_PUBLIC_APP_URL. */
export const siteUrl = normalizeSiteUrl(process.env.NEXT_PUBLIC_APP_URL);

type PageMetadataInput = {
  title: string;
  /** Absolute path on this site, e.g. "/privacy". */
  path: string;
  description?: string;
  /** Keep the title exact instead of applying the root layout's "%s · Readshelf" template. */
  absoluteTitle?: boolean;
};

/** Shared metadata for indexable public pages (D104). */
export function buildPageMetadata({
  title,
  path,
  description = SITE_DESCRIPTION,
  absoluteTitle = false,
}: PageMetadataInput): Metadata {
  return {
    metadataBase: new URL(siteUrl),
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title,
      description,
      url: path,
      locale: "en_US",
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}
