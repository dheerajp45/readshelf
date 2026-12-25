import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import type { Request, RequestHandler } from "express";
import { env } from "../env.js";
import { AppError } from "../errors.js";
import { logSecurity } from "./security-log.js";

/** Internal header carrying the one client IP everything uses. Always overwritten, so clients can't fake it. */
export const CLIENT_IP_HEADER = "x-client-ip";
const SECRET_HEADER = "x-readshelf-proxy-secret";
const FORWARDED_IP_HEADER = "x-readshelf-client-ip";

function sameSecret(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Only the web app's proxy may call the API (D119). It proves itself with a shared secret and
 * passes the visitor's real address; without that, every visitor would share the proxy's address
 * and anyone calling the API host directly could invent one.
 */
export function trustedProxy(secret = env.PROXY_SHARED_SECRET): RequestHandler {
  return (req, _res, next) => {
    let ip = req.ip ?? req.socket.remoteAddress ?? "";
    if (secret) {
      if (!sameSecret(req.get(SECRET_HEADER) ?? "", secret)) {
        logSecurity("proxy_rejected", req);
        next(new AppError(403, "DIRECT_ACCESS", "Open Readshelf from its website."));
        return;
      }
      const forwarded = req.get(FORWARDED_IP_HEADER) ?? "";
      if (isIP(forwarded)) {
        ip = forwarded;
      }
    }
    delete req.headers[SECRET_HEADER];
    delete req.headers[FORWARDED_IP_HEADER];
    req.headers[CLIENT_IP_HEADER] = ip;
    next();
  };
}

export function clientIp(req: Request): string {
  return req.get(CLIENT_IP_HEADER) || req.ip || "unknown";
}
