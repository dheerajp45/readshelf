import { Resolver } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { AppError } from "../errors.js";

/**
 * SSRF guard for webhook URLs (D066, D090).
 * HTTPS on port 443 only. The host is resolved once at send time, every address must be public,
 * and the caller connects only to those addresses (never resolving again, never redirecting).
 */

/** Names that only mean something inside a private network. */
const PRIVATE_SUFFIXES = [
  "localhost",
  "localdomain",
  "local",
  "internal",
  "intranet",
  "lan",
  "home",
  "corp",
  "home.arpa",
];

const blockedV4 = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], // unspecified, "this network"
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8],
  ["168.63.129.16", 32], // Azure host agent
  ["169.254.0.0", 16], // link-local, cloud metadata
  ["172.16.0.0", 12],
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // 6to4 relay
  ["192.168.0.0", 16],
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, broadcast
] as const) {
  blockedV4.addSubnet(net, prefix, "ipv4");
}

// Everything outside 2000::/3 is refused: loopback, ULA, link-local, multicast, NAT64 and
// IPv4-mapped/compatible addresses in any notation.
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");

const blockedV6 = new BlockList();
for (const [net, prefix] of [
  ["2001::", 23], // IETF assignments: Teredo, benchmarking, ORCHID
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4
  ["3ffe::", 16], // old 6bone
  ["3fff::", 20], // documentation
] as const) {
  blockedV6.addSubnet(net, prefix, "ipv6");
}

/** True only for ordinary public internet addresses. */
export function isPublicIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) {return !blockedV4.check(ip, "ipv4");}
  if (version === 6) {
    if (ip.includes("%")) {return false;} // zone ids are local by definition
    return globalV6.check(ip, "ipv6") && !blockedV6.check(ip, "ipv6");
  }
  return false;
}

/** Host as used for DNS and connecting: no IPv6 brackets, no trailing dot. */
export function webhookHost(url: URL): string {
  return url.hostname.toLowerCase().replaceAll(/^\[|\]$/g, "").replace(/\.$/, "");
}

function isPrivateName(host: string): boolean {
  return (
    !host.includes(".") || // single-label names only resolve on private networks
    PRIVATE_SUFFIXES.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))
  );
}

/** Validate the URL before saving it. Addresses are checked again at send time. */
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
  if (url.port !== "") {
    throw new AppError(400, "VALIDATION_ERROR", "Webhook URLs must use the standard HTTPS port (443).");
  }
  const host = webhookHost(url);
  if (isIP(host)) {
    if (!isPublicIp(host)) {
      throw new AppError(400, "VALIDATION_ERROR", "Webhook URLs can't target private addresses.");
    }
  } else if (isPrivateName(host)) {
    throw new AppError(400, "VALIDATION_ERROR", "That webhook host isn't allowed.");
  }
  return url;
}

export type ResolveHost = (host: string, signal: AbortSignal) => Promise<Array<string>>;

/** DNS only (no hosts file), and cancellable, so a slow name server can't outlive the deadline. */
const resolveWithDns: ResolveHost = async (host, signal) => {
  const resolver = new Resolver({ timeout: 2500, tries: 2 });
  const cancel = () => {
    resolver.cancel();
  };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const results = await Promise.allSettled([resolver.resolve4(host), resolver.resolve6(host)]);
    return results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  } finally {
    signal.removeEventListener("abort", cancel);
  }
};

/**
 * Resolve once and return the addresses that may be connected to. One private address refuses
 * the whole host: a name that mixes public and private answers is not a normal webhook.
 */
export async function resolvePublicAddresses(
  url: URL,
  signal: AbortSignal,
  resolve: ResolveHost = resolveWithDns,
): Promise<Array<string>> {
  const host = webhookHost(url);
  const addresses = isIP(host) ? [host] : await resolve(host, signal);
  if (addresses.length === 0) {
    throw new AppError(400, "WEBHOOK_DNS_FAILED", "Couldn't resolve the webhook host.");
  }
  if (!addresses.every(isPublicIp)) {
    throw new AppError(400, "WEBHOOK_SSRF_BLOCKED", "The webhook host isn't a public address.");
  }
  return addresses;
}
