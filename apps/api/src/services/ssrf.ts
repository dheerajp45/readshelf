import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { AppError } from "../errors.js";

/**
 * SSRF guard for webhook URLs (D066, D090).
 * HTTPS only; resolve hostname at send time; block private / loopback / link-local.
 * Callers must not follow redirects.
 */

const BLOCKED_HOSTNAMES = new Set(["localhost", "metadata.google.internal"]);

function isPrivateOrLocalIp(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const parts = ip.split(".").map(Number);
    const [a, b] = parts;
    if (a === 10) {return true;}
    if (a === 127) {return true;}
    if (a === 0) {return true;}
    if (a === 169 && b === 254) {return true;}
    if (a === 172 && b !== undefined && b >= 16 && b <= 31) {return true;}
    if (a === 192 && b === 168) {return true;}
    if (a === 100 && b !== undefined && b >= 64 && b <= 127) {return true;} // CGNAT
    return false;
  }
  if (v === 6) {
    const lower = ip.toLowerCase();
    if (lower === "::1") {return true;}
    if (lower.startsWith("fc") || lower.startsWith("fd")) {return true;} // ULA
    if (lower.startsWith("fe80:")) {return true;} // link-local
    if (lower.startsWith("::ffff:")) {
      const mapped = lower.slice("::ffff:".length);
      if (isIP(mapped) === 4) {return isPrivateOrLocalIp(mapped);}
    }
    return false;
  }
  return true;
}

/** Validate URL shape before save (HTTPS only). DNS checked again at send. */
export function assertHttpsWebhookUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AppError(400, "VALIDATION_ERROR", "Webhook URL isn't valid.");
  }
  if (url.protocol !== "https:") {
    throw new AppError(400, "VALIDATION_ERROR", "Webhook URLs must use HTTPS.");
  }
  if (url.username || url.password) {
    throw new AppError(400, "VALIDATION_ERROR", "Webhook URLs can't include credentials.");
  }
  const host = url.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(host) || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new AppError(400, "VALIDATION_ERROR", "That webhook host isn't allowed.");
  }
  if (isIP(host) && isPrivateOrLocalIp(host)) {
    throw new AppError(400, "VALIDATION_ERROR", "Webhook URLs can't target private addresses.");
  }
  return url;
}

/** Resolve hostname and reject private IPs (D090 — check at send time). */
export async function assertWebhookUrlSafeToFetch(raw: string): Promise<URL> {
  const url = assertHttpsWebhookUrl(raw);
  const host = url.hostname;
  if (isIP(host)) {
    if (isPrivateOrLocalIp(host)) {
      throw new AppError(400, "WEBHOOK_SSRF_BLOCKED", "Webhook target resolved to a private address.");
    }
    return url;
  }
  let records: Array<string>;
  try {
    const result = await lookup(host, { all: true, verbatim: true });
    records = result.map((r) => r.address);
  } catch {
    throw new AppError(400, "WEBHOOK_DNS_FAILED", "Couldn't resolve the webhook host.");
  }
  if (records.length === 0) {
    throw new AppError(400, "WEBHOOK_DNS_FAILED", "Couldn't resolve the webhook host.");
  }
  for (const addr of records) {
    if (isPrivateOrLocalIp(addr)) {
      throw new AppError(400, "WEBHOOK_SSRF_BLOCKED", "Webhook target resolved to a private address.");
    }
  }
  return url;
}
