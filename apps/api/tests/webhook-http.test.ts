import type { TLSSocket } from "node:tls";
import { createServer } from "node:https";
import type { Server } from "node:https";
import type { RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { postPinned, sendWebhook } from "../src/services/webhook-http.js";
import { makeTestCert } from "./helpers/test-cert.js";

const HOST = "hooks.example.com";
const good = makeTestCert(HOST);
const servers: Array<Server> = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => {
            resolve();
          });
          server.closeAllConnections();
        }),
    ),
  );
});

async function listen(handler: RequestListener, cert = good): Promise<number> {
  const server = createServer(cert, handler);
  servers.push(server);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve();
    });
  });
  return (server.address() as AddressInfo).port;
}

/** The real sender, with public DNS answers swapped for the local server after the checks. */
function send(port: number, options: { url?: string; timeoutMs?: number; ca?: string } = {}) {
  return sendWebhook(
    { url: options.url ?? `https://${HOST}/hook?a=1`, headers: { "X-Test": "yes" }, body: '{"é":1}' },
    {
      resolve: async () => ["8.8.8.8"],
      post: (args) => postPinned({ ...args, addresses: ["127.0.0.1"], port, ca: options.ca ?? good.cert }),
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
    },
  );
}

describe("sendWebhook", () => {
  it("posts to the pinned address with the right SNI, Host and body, ignoring proxy settings", async () => {
    vi.stubEnv("HTTPS_PROXY", "http://127.0.0.1:1");
    vi.stubEnv("NODE_USE_ENV_PROXY", "1");
    let seen: Record<string, unknown> = {};
    const port = await listen((req, res) => {
      let body = "";
      req.setEncoding("utf8");
      req.on("data", (chunk: string) => {
        body += chunk;
      });
      req.on("end", () => {
        const { servername } = req.socket as TLSSocket & { servername?: string };
        seen = { method: req.method, url: req.url, host: req.headers.host, test: req.headers["x-test"], body, servername };
        res.end("ok");
      });
    });
    await expect(send(port)).resolves.toEqual({ ok: true, statusCode: 200, error: null });
    expect(seen).toEqual({
      method: "POST",
      url: "/hook?a=1",
      host: `${HOST}:${port}`,
      test: "yes",
      body: '{"é":1}',
      servername: HOST,
    });
  });

  it("never connects when DNS gives a private address", async () => {
    const post = vi.fn(async () => 200);
    const resolve = vi.fn(async () => ["8.8.8.8", "169.254.169.254"]);
    const result = await sendWebhook({ url: `https://${HOST}/`, headers: {}, body: "" }, { resolve, post });
    expect(result.ok).toBe(false);
    expect(result.error).not.toMatch(/169|private/);
    expect(resolve).toHaveBeenCalledOnce();
    expect(post).not.toHaveBeenCalled();
  });

  it("resolves once and passes on only the checked addresses (no rebinding)", async () => {
    const answers = [["8.8.8.8"], ["127.0.0.1"]];
    const resolve = vi.fn(async () => answers.shift() ?? []);
    const post = vi.fn(async (_args: { addresses: Array<string> }) => 200);
    await sendWebhook({ url: `https://${HOST}/`, headers: {}, body: "" }, { resolve, post });
    expect(resolve).toHaveBeenCalledOnce();
    expect(post.mock.calls[0]![0].addresses).toEqual(["8.8.8.8"]);
  });

  it("gives the same message for a private address and an unknown host", async () => {
    const run = (addresses: Array<string>) =>
      sendWebhook({ url: `https://${HOST}/`, headers: {}, body: "" }, { resolve: async () => addresses });
    expect((await run(["10.0.0.1"])).error).toBe((await run([])).error);
  });

  it("doesn't follow redirects", async () => {
    let hits = 0;
    const port = await listen((_req, res) => {
      hits += 1;
      res.writeHead(302, { Location: "/elsewhere" }).end();
    });
    await expect(send(port)).resolves.toMatchObject({ ok: false, statusCode: 302 });
    expect(hits).toBe(1);
  });

  it("rejects a certificate for another name", async () => {
    const other = makeTestCert("other.example.com");
    const port = await listen((_req, res) => res.end(), other);
    await expect(send(port, { ca: other.cert })).resolves.toEqual({
      ok: false,
      statusCode: null,
      error: "The server's HTTPS certificate isn't valid.",
    });
  });

  it("rejects an untrusted certificate even when Node is told not to check", async () => {
    vi.stubEnv("NODE_TLS_REJECT_UNAUTHORIZED", "0");
    const port = await listen((_req, res) => res.end());
    await expect(send(port, { ca: makeTestCert("ca.example.com").cert })).resolves.toMatchObject({
      ok: false,
      error: "The server's HTTPS certificate isn't valid.",
    });
  });

  it("times out a server that never answers", async () => {
    const port = await listen(() => undefined);
    await expect(send(port, { timeoutMs: 300 })).resolves.toEqual({
      ok: false,
      statusCode: null,
      error: "The server took too long to answer.",
    });
  });

  it("times out a DNS lookup that never answers", async () => {
    const result = await sendWebhook(
      { url: `https://${HOST}/`, headers: {}, body: "" },
      { resolve: () => new Promise<never>(() => {}), timeoutMs: 100 },
    );
    expect(result.error).toBe("The server took too long to answer.");
  });

  it("hangs up on an endless reply but keeps its status", async () => {
    let closed = false;
    let sent = 0;
    const port = await listen((_req, res) => {
      const timer = setInterval(() => {
        sent += 1;
        res.write(Buffer.alloc(2000));
      }, 5);
      res.on("close", () => {
        closed = true;
        clearInterval(timer);
      });
    });
    await expect(send(port)).resolves.toMatchObject({ ok: true, statusCode: 200 });
    await vi.waitFor(() => {
      expect(closed).toBe(true);
    });
    expect(sent).toBeLessThan(100);
  });

  it("ends a slow reply at the deadline", async () => {
    const port = await listen((_req, res) => {
      res.write("x");
    });
    const started = performance.now();
    await expect(send(port, { timeoutMs: 300 })).resolves.toMatchObject({ statusCode: 200 });
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it("hides network details when the connection fails", async () => {
    const port = await listen((req) => {
      req.socket.destroy();
    });
    await expect(send(port)).resolves.toEqual({
      ok: false,
      statusCode: null,
      error: "Couldn't connect to the server.",
    });
  });
});
