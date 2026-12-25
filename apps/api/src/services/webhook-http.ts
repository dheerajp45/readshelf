import { Agent, request } from "node:https";
import { isIP } from "node:net";
import type { LookupFunction } from "node:net";
import { AppError } from "../errors.js";
import { WEBHOOK_DELIVERY_TIMEOUT_MS, WEBHOOK_MAX_RESPONSE_BYTES } from "./m5-limits.js";
import { assertHttpsWebhookUrl, resolvePublicAddresses, webhookHost } from "./ssrf.js";
import type { ResolveHost } from "./ssrf.js";

export type DeliveryResult = {
  ok: boolean;
  statusCode: number | null;
  /** Shown to the user: never raw network errors or addresses. */
  error: string | null;
};

type PostArgs = {
  url: URL;
  /** Already checked by resolvePublicAddresses. The only places we connect to. */
  addresses: Array<string>;
  headers: Record<string, string>;
  body: string;
  signal: AbortSignal;
  /** Tests only: a local server's port and certificate. */
  port?: number;
  ca?: string;
};

/** One HTTPS POST to a pinned address. Resolves with the status; the reply body is thrown away. */
export function postPinned(args: PostArgs): Promise<number> {
  const host = webhookHost(args.url);
  // IPv4 first: many hosts have no IPv6 route.
  const pinned = args.addresses
    .map((address) => ({ address, family: isIP(address) }))
    .toSorted((a, b) => a.family - b.family);
  const lookup: LookupFunction = (_hostname, options, callback) => {
    if (options.all) {
      callback(null, pinned);
    } else {
      callback(null, pinned[0]!.address, pinned[0]!.family);
    }
  };

  return new Promise((resolve, reject) => {
    // Own agent: no shared sockets, and the global agent's proxy settings don't apply.
    const agent = new Agent({
      keepAlive: false,
      autoSelectFamily: true,
      autoSelectFamilyAttemptTimeout: 2000,
    });
    // Once known, the status stands: retrying after a cut-off reply would deliver twice.
    let status: number | undefined;
    const fail = (error: Error) => {
      if (status === undefined) {
        reject(error);
      } else {
        resolve(status);
      }
    };
    const req = request(
      {
        agent,
        host,
        port: args.port ?? 443,
        servername: isIP(host) ? "" : host,
        lookup,
        rejectUnauthorized: true,
        ...(args.ca ? { ca: args.ca } : {}),
        method: "POST",
        path: `${args.url.pathname}${args.url.search}`,
        headers: { ...args.headers, "Content-Length": String(Buffer.byteLength(args.body)) },
        maxHeaderSize: 8192,
        signal: args.signal,
      },
      (res) => {
        // Read a little so the receiver can finish, then hang up.
        const code = res.statusCode ?? 0;
        status = code;
        const done = () => {
          resolve(code);
          req.destroy();
        };
        let received = 0;
        res.on("data", (chunk: Buffer) => {
          received += chunk.length;
          if (received > WEBHOOK_MAX_RESPONSE_BYTES) {done();}
        });
        res.on("end", done);
        res.on("error", done);
        res.on("close", done);
      },
    );
    req.on("error", fail);
    req.on("close", () => {
      fail(new Error("Connection closed"));
    });
    req.end(args.body);
  });
}

const CERTIFICATE_ERROR = /CERT|SELF_SIGNED|UNABLE_TO|ERR_TLS|ERR_SSL|EPROTO/;

function safeMessage(error: unknown): string {
  if (error instanceof AppError) {
    // Same text for "no such host" and "private address", so replies can't map our network.
    return error.code === "VALIDATION_ERROR"
      ? error.message
      : "Couldn't reach that address. Use a public HTTPS address.";
  }
  const code = error instanceof Error && "code" in error ? String(error.code) : "";
  return CERTIFICATE_ERROR.test(code)
    ? "The server's HTTPS certificate isn't valid."
    : "Couldn't connect to the server.";
}

/** Check, resolve, connect and read under one deadline. Never throws. */
export async function sendWebhook(
  args: { url: string; headers: Record<string, string>; body: string },
  options: {
    resolve?: ResolveHost;
    post?: (args: PostArgs) => Promise<number>;
    timeoutMs?: number;
  } = {},
): Promise<DeliveryResult> {
  const controller = new AbortController();
  const { signal } = controller;
  const timer = setTimeout(() => {
    controller.abort();
  }, options.timeoutMs ?? WEBHOOK_DELIVERY_TIMEOUT_MS);
  try {
    const url = assertHttpsWebhookUrl(args.url);
    const addresses = await Promise.race([
      resolvePublicAddresses(url, signal, options.resolve),
      new Promise<never>((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          reject(new Error("Timed out"));
        });
      }),
    ]);
    signal.throwIfAborted();
    const statusCode = await (options.post ?? postPinned)({
      url,
      addresses,
      headers: args.headers,
      body: args.body,
      signal,
    });
    if (statusCode >= 200 && statusCode < 300) {return { ok: true, statusCode, error: null };}
    const redirect = statusCode >= 300 && statusCode < 400;
    return {
      ok: false,
      statusCode,
      error: redirect ? `HTTP ${statusCode} (redirects aren't followed)` : `HTTP ${statusCode}`,
    };
  } catch (error) {
    return {
      ok: false,
      statusCode: null,
      error: signal.aborted ? "The server took too long to answer." : safeMessage(error),
    };
  } finally {
    clearTimeout(timer);
  }
}
