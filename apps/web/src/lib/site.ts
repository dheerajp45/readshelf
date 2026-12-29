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
    // The picture comes from the page's opengraph-image file; X falls back to og:image.
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

type JsonLdNode = Record<string, unknown>;

/** Who runs the site and what the app is (D130). No prices or ratings: none are published. */
export function siteJsonLd(): JsonLdNode {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${siteUrl}/#organization`,
        name: SITE_NAME,
        url: `${siteUrl}/`,
        logo: `${siteUrl}/icons/icon-512.png`,
      },
      {
        "@type": "WebSite",
        "@id": `${siteUrl}/#website`,
        name: SITE_NAME,
        url: `${siteUrl}/`,
        publisher: { "@id": `${siteUrl}/#organization` },
      },
      appJsonLd(),
    ],
  };
}

/** The web app itself; pages that describe it link to this node. */
export function appJsonLd(): JsonLdNode {
  return {
    "@type": "WebApplication",
    "@id": `${siteUrl}/#app`,
    name: SITE_NAME,
    url: `${siteUrl}/`,
    description: SITE_DESCRIPTION,
    applicationCategory: "ReferenceApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires a modern web browser and an internet connection.",
    featureList: [
      "Read your own PDF and EPUB books in the browser",
      "Reading place saved and synced across devices",
      "Highlights, notes and bookmarks",
      "Daily review of past highlights",
      "Export highlights and notes as Markdown or CSV",
      "Reading time, streaks and a yearly goal",
    ],
    publisher: { "@id": `${siteUrl}/#organization` },
  };
}

/** A public page about the app, with its place under the home page and optional questions. */
export function pageJsonLd({
  name,
  path,
  description,
  faq = [],
}: {
  name: string;
  path: string;
  description: string;
  faq?: ReadonlyArray<{ question: string; answer: string }>;
}): JsonLdNode {
  const url = `${siteUrl}${path}`;
  const graph: Array<JsonLdNode> = [
    {
      "@type": "WebPage",
      "@id": url,
      url,
      name,
      description,
      isPartOf: { "@id": `${siteUrl}/#website` },
      about: { "@id": `${siteUrl}/#app` },
      breadcrumb: { "@id": `${url}#breadcrumb` },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${url}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${siteUrl}/` },
        { "@type": "ListItem", position: 2, name, item: url },
      ],
    },
    {
      "@type": "Organization",
      "@id": `${siteUrl}/#organization`,
      name: SITE_NAME,
      url: `${siteUrl}/`,
    },
    {
      "@type": "WebSite",
      "@id": `${siteUrl}/#website`,
      name: SITE_NAME,
      url: `${siteUrl}/`,
    },
    appJsonLd(),
  ];
  if (faq.length > 0) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${url}#faq`,
      mainEntity: faq.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}
