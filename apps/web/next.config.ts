import type { NextConfig } from "next";
import { parseStorageOrigins, securityHeaders } from "./security-headers";

/** Where Express listens. Server-side only — the browser never sees this URL (D080). */
const API_URL = process.env.API_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Checking an uploaded book can take over a minute; Next's proxy gives up after 30 s by default.
  experimental: { proxyTimeout: 120_000 },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

  /**
   * D080: the browser calls /api/* on this origin; Next.js forwards it to Express.
   *   /api/auth/*  → Better Auth
   *   /api/v1/*    → REST API (D098)
   * Result: first-party session cookie, no CORS, works in Safari.
   */
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },

  async headers() {
    const isDev = process.env.NODE_ENV === "development";
    if (!isDev && !process.env.STORAGE_ORIGINS) {
      // eslint-disable-next-line no-console -- shows up in the build log
      console.warn("STORAGE_ORIGINS is not set: the CSP allows any Cloudflare R2 or Neon host.");
    }
    return [
      {
        source: "/:path*",
        headers: securityHeaders({
          storageOrigins: parseStorageOrigins(process.env.STORAGE_ORIGINS),
          isDev,
        }),
      },
      // A cached worker file would delay its own replacement.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      // pdf.js files keep their names between versions, so cache for a day, then refresh in the background.
      {
        source: "/pdfjs/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
    ];
  },
};

export default nextConfig;
