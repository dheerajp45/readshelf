/**
 * Browser security headers for every response (F2). Used by next.config.ts.
 *
 * Why script-src has 'unsafe-inline': pages are prerendered (cacheComponents), so there is no request
 * to make a nonce for, and Next's inline data scripts differ per page and per build, so a fixed hash
 * list can't cover them. Adding any hash would also switch 'unsafe-inline' off. So this policy does
 * not stop an injected inline script. It does stop scripts, frames, images, fonts and form posts to
 * other sites, which is what an uploaded book could otherwise reach.
 *
 * One policy for all pages: moving from the library to the reader keeps the first page's policy, so
 * a tighter one on other pages would break the reader. EPUB chapters are srcdoc frames and inherit it.
 */

/** Used when STORAGE_ORIGINS is missing, so book downloads and uploads still work. */
export const DEFAULT_STORAGE_ORIGINS = [
  "https://*.r2.cloudflarestorage.com",
  "https://*.neon.tech",
] as const;

/**
 * STORAGE_ORIGINS: origins of the S3-compatible storage, separated by spaces or commas, for example
 * `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`. Read when the app is built. Paths are dropped and
 * anything that isn't an http(s) origin is ignored, so a bad value can't add other CSP rules.
 */
export function parseStorageOrigins(value: string | undefined): Array<string> {
  const origins = (value ?? "").split(/[\s,]+/).flatMap((entry) => {
    const match = /^(https?:\/\/(?:\*\.)?[a-z0-9.-]+(?::\d+)?)(?:\/[^;]*)?$/i.exec(entry);
    return match ? [match[1]!.toLowerCase()] : [];
  });
  return origins.length > 0 ? [...new Set(origins)] : [...DEFAULT_STORAGE_ORIGINS];
}

export function contentSecurityPolicy({
  storageOrigins,
  isDev,
}: {
  storageOrigins: ReadonlyArray<string>;
  isDev: boolean;
}): string {
  // Dev also reaches storage or a test server running on this machine
  const storage = [...storageOrigins, ...(isDev ? ["http://localhost:*", "http://127.0.0.1:*"] : [])];
  const directives: Record<string, ReadonlyArray<string>> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      "'wasm-unsafe-eval'", // pdf.js image decoders
      // React's dev error overlay uses eval; Vercel Analytics loads its debug script in dev only
      ...(isDev ? ["'unsafe-eval'", "https://va.vercel-scripts.com"] : []),
    ],
    // blob: and data: are stylesheets, pictures and fonts unpacked from an EPUB
    "style-src": ["'self'", "'unsafe-inline'", "blob:", "data:"],
    "img-src": ["'self'", "blob:", "data:", ...storage],
    "font-src": ["'self'", "blob:", "data:"],
    "media-src": ["'self'", "blob:", "data:"],
    "connect-src": ["'self'", ...storage, ...(isDev ? ["ws:", "wss:"] : [])],
    "worker-src": ["'self'", "blob:"],
    "frame-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}

export function securityHeaders({
  storageOrigins,
  isDev,
}: {
  storageOrigins: ReadonlyArray<string>;
  isDev: boolean;
}): Array<{ key: string; value: string }> {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy({ storageOrigins, isDev }) },
    // This host only: a custom domain may have other subdomains that aren't ready for HTTPS.
    ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000" }]),
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" }, // older browsers; frame-ancestors covers the rest
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
    },
  ];
}
