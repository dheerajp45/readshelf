import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("../src/env.js", () => ({
  env: { NODE_ENV: "test", WEB_ORIGIN: "http://localhost:3000", TRUST_PROXY: 1 },
  isProduction: false,
}));

import { errorHandler } from "../src/errors.js";
import { clientIp, trustedProxy } from "../src/services/client-ip.js";
import { shortIp } from "../src/services/security-log.js";

const SECRET = "s".repeat(40);

describe("trusted proxy (D119)", () => {
  const app = express();
  app.set("trust proxy", 1);
  app.use(trustedProxy(SECRET));
  app.get("/ip", (req, res) => {
    res.json({ ip: clientIp(req), leaked: req.get("x-readshelf-proxy-secret") ?? null });
  });
  app.use(errorHandler);
  const server = app.listen(0, "127.0.0.1");
  let url = "";
  beforeAll(async () => {
    if (!server.listening) {
      await new Promise<void>((resolve) => {
        server.once("listening", () => resolve());
      });
    }
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/ip`;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterAll(() => {
    server.close();
    vi.restoreAllMocks();
  });

  it("turns away anyone calling the API host directly", async () => {
    for (const headers of [
      {},
      { "x-readshelf-proxy-secret": "wrong" },
      { "x-client-ip": "9.9.9.9", "x-forwarded-for": "9.9.9.9" },
    ] as Array<Record<string, string>>) {
      expect((await fetch(url, { headers })).status).toBe(403);
    }
  });

  it("uses the visitor address from the web app and ignores invented ones", async () => {
    const response = await fetch(url, {
      headers: {
        "x-readshelf-proxy-secret": SECRET,
        "x-readshelf-client-ip": "203.0.113.7",
        "x-client-ip": "9.9.9.9",
        "x-forwarded-for": "8.8.8.8",
      },
    });
    expect(await response.json()).toEqual({ ip: "203.0.113.7", leaked: null });
  });
});

describe("security log", () => {
  it("keeps only the network part of an address", () => {
    expect(shortIp("203.0.113.7")).toBe("203.0.113.x");
    expect(shortIp("::ffff:203.0.113.7")).toBe("203.0.113.x");
    expect(shortIp("2001:db8:1:2::5")).toBe("2001:db8:1::x");
    expect(shortIp("")).toBe("unknown");
  });
});
