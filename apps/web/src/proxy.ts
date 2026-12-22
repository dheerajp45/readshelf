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
    if (process.env.VERCEL === "1") {return NextResponse.next();}
    const headers = new Headers(request.headers);
    headers.delete("x-forwarded-for");
    headers.delete("x-real-ip");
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
  matcher: ["/api/:path*", "/home/:path*", "/library/:path*", "/analytics/:path*", "/settings/:path*", "/read/:path*"],
};
