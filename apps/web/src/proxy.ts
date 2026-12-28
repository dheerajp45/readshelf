import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSessionCookie } from "better-auth/cookies";

/**
 * Next.js 16 "proxy" (formerly middleware). Two jobs:
 *
 * 1. /api/* (forwarded to Express by the rewrite in next.config.ts, D080):
 *    Next.js passes a client's own X-Forwarded-For header straight through, so anyone could fake
 *    their IP and dodge rate limits (D064). Off Vercel we strip it; on Vercel the header is set by
 *    Vercel's edge from the real connection, so it is kept.
 *
 * 2. App pages: optimistic auth check — only looks for the session cookie (the API still verifies
 *    every request). Signed-out visitors go to sign-in and come back afterwards.
 */
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const onVercel = process.env.VERCEL === "1";
    const headers = new Headers(request.headers);
    // Only this proxy may vouch for a visitor's address (D119).
    headers.delete("x-readshelf-proxy-secret");
    headers.delete("x-readshelf-client-ip");
    if (!onVercel) {
      headers.delete("x-forwarded-for");
      headers.delete("x-real-ip");
    }
    const secret = process.env.PROXY_SHARED_SECRET?.trim();
    if (secret) {
      headers.set("x-readshelf-proxy-secret", secret);
      // Vercel sets this one from the real connection; clients can't.
      const ip = onVercel ? request.headers.get("x-vercel-forwarded-for") : null;
      if (ip) {headers.set("x-readshelf-client-ip", ip.split(",")[0]!.trim());}
    }
    return NextResponse.next({ request: { headers } });
  }

  if (!getSessionCookie(request)) {
    const signIn = new URL("/sign-in", request.url);
    signIn.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(signIn);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*", "/home/:path*", "/library/:path*", "/highlights/:path*", "/analytics/:path*", "/settings/:path*", "/read/:path*"],
};
