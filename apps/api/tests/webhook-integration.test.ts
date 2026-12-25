/**
 * Database-backed checks for webhook claiming, retries, fairness, switching off and rotation.
 * Same rule as database-integration.test.ts: runs only against an isolated TEST_DATABASE_URL.
 * Nothing is sent over the network: the sender is replaced.
 */
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { Request } from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import type * as Worker from "../src/jobs/webhook-worker.js";
import type * as Events from "../src/services/events.js";
import type * as Deliver from "../src/services/webhook-deliver.js";
import type { DeliveryResult } from "../src/services/webhook-http.js";
import { verifyWebhookSignature } from "../src/services/webhook-sign.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const enabled = Boolean(testDatabaseUrl) && testDatabaseUrl !== process.env.DATABASE_URL;

const network = vi.hoisted(() => ({
  send: vi.fn<(args: { url: string; headers: Record<string, string>; body: string }) => Promise<DeliveryResult>>(),
}));
vi.mock("../src/services/webhook-http.js", () => ({ sendWebhook: network.send }));
vi.mock("../src/middleware/rate-limit.js", async (original) => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => {
    next();
  };
  return { ...(await original<object>()), mutationLimiter: pass, webhookTestLimiter: pass };
});
vi.mock("../src/middleware/session.js", async (original) => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => {
    next();
  };
  return {
    ...(await original<object>()),
    requireSession: pass,
    requireVerifiedEmail: pass,
    currentUser: (req: Request) => ({ id: req.header("x-test-user") }),
  };
});

const HOUR = 3_600_000;
const OK: DeliveryResult = { ok: true, statusCode: 200, error: null };
const FAIL: DeliveryResult = { ok: false, statusCode: 500, error: "HTTP 500" };
const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

describe.skipIf(!enabled)("webhooks against a real database", { timeout: 30_000 }, () => {
  let prisma: PrismaClient;
  let server: Server;
  let base = "";
  let worker: typeof Worker;
  let deliver: typeof Deliver;
  let events: typeof Events;
  const userIds: Array<string> = [];

  beforeAll(async () => {
    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.WEBHOOKS_ENABLED = "true";
    process.env.WEBHOOK_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
    ({ prisma } = await import("../src/db.js"));
    worker = await import("../src/jobs/webhook-worker.js");
    deliver = await import("../src/services/webhook-deliver.js");
    events = await import("../src/services/events.js");
    const { errorHandler } = await import("../src/errors.js");
    const { webhooksRouter } = await import("../src/routes/webhooks.js");
    const express = (await import("express")).default;
    server = express().use(express.json()).use("/webhooks", webhooksRouter).use(errorHandler).listen(0);
    await new Promise<void>((resolve) => {
      server.once("listening", () => {
        resolve();
      });
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhooks`;
  });

  beforeEach(async () => {
    network.send.mockReset().mockResolvedValue(OK);
    // Each test starts with an empty queue
    await prisma.user.deleteMany({ where: { id: { in: userIds.splice(0) } } });
  });

  afterAll(async () => {
    await prisma?.user.deleteMany({ where: { id: { in: userIds } } });
    server?.close();
    await prisma?.$disconnect();
  });

  async function createUser() {
    const id = crypto.randomUUID();
    await prisma.user.create({ data: { id, name: "Hook Owner", email: `hooks-${id}@example.test` } });
    userIds.push(id);
    return id;
  }

  async function call(userId: string, method: string, path = "", body?: unknown) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { "x-test-user": userId, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    return { status: res.status, json: text ? JSON.parse(text) : null };
  }

  const newHook = (name = "a") => ({ url: `https://${name}.example.com/hook`, subscribedTypes: ["note.created"] });

  async function createEndpoint(userId: string, name = "a"): Promise<{ id: string; secret: string }> {
    const { status, json } = await call(userId, "POST", "", newHook(name));
    expect(status).toBe(201);
    return json.endpoint as { id: string; secret: string };
  }

  const record = (userId: string) => events.recordEvent({ userId, type: "note.created", payload: { n: 1 } });
  const rowsOf = (endpointId: string) =>
    prisma.webhookOutbox.findMany({ where: { endpointId }, orderBy: { createdAt: "asc" } });
  const makeDue = (endpointId: string) =>
    prisma.webhookOutbox.updateMany({ where: { endpointId, status: "pending" }, data: { nextAttemptAt: new Date(0) } });
  const endpointRow = (id: string) => prisma.webhookEndpoint.findUniqueOrThrow({ where: { id } });

  it("keeps the endpoint limit under parallel requests", async () => {
    const userId = await createUser();
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => call(userId, "POST", "", newHook(`h${i}`))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(5);
    const refused = results.filter((r) => r.status !== 201);
    expect(refused.every((r) => r.status === 409 && r.json.error.code === "LIMIT_REACHED")).toBe(true);
    const list = await call(userId, "GET");
    expect(list.json.enabled).toBe(true);
    expect(list.json.endpoints).toHaveLength(5);
    expect(list.json.endpoints[0].disabledReason).toBeNull();
  });

  it("delivers a row once when several workers run together", async () => {
    const userId = await createUser();
    const { id } = await createEndpoint(userId);
    await Promise.all(Array.from({ length: 10 }, () => record(userId)));
    network.send.mockImplementation(async () => {
      await sleep(20);
      return OK;
    });
    await Promise.all([1, 2, 3].map(() => worker.runWebhookWorkerOnce()));
    const delivered = network.send.mock.calls.map(([args]) => (JSON.parse(args.body) as { id: string }).id);
    expect(delivered).toHaveLength(10);
    expect(new Set(delivered).size).toBe(10);
    expect((await rowsOf(id)).every((r) => r.status === "delivered" && r.attempts === 1)).toBe(true);
  });

  it("sends a test to that endpoint only, once, even while the worker runs", async () => {
    const userId = await createUser();
    const { id } = await createEndpoint(userId, "a");
    const other = await call(userId, "POST", "", { ...newHook("b"), subscribedTypes: ["progress.updated"] });
    network.send.mockImplementation(async () => {
      await sleep(200);
      return OK;
    });
    const test = call(userId, "POST", `/${id}/test`, {});
    await vi.waitFor(() => {
      expect(network.send).toHaveBeenCalledOnce();
    });
    expect(await worker.runWebhookWorkerOnce()).toBe(0);
    expect((await test).json.delivery).toMatchObject({ ok: true, statusCode: 200, error: null });
    expect(network.send).toHaveBeenCalledOnce();
    expect(await rowsOf(other.json.endpoint.id)).toHaveLength(0);
  });

  it("doesn't retry a failed test or blame the endpoint for it", async () => {
    const userId = await createUser();
    const { id } = await createEndpoint(userId);
    network.send.mockResolvedValue(FAIL);
    expect((await call(userId, "POST", `/${id}/test`, {})).json.delivery.error).toBe("HTTP 500");
    expect((await rowsOf(id))[0]).toMatchObject({ status: "failed", attempts: 1 });
    expect((await endpointRow(id)).consecutiveFailures).toBe(0);
  });

  it("recovers a row left behind by a crash, and gives up after the last try", async () => {
    const userId = await createUser();
    const { id } = await createEndpoint(userId);
    await record(userId);
    const [row] = await rowsOf(id);
    const lease = { status: "pending" as const, attempts: 1 };
    await prisma.webhookOutbox.update({
      where: { id: row!.id },
      data: { ...lease, nextAttemptAt: new Date(Date.now() + 30_000) },
    });
    expect(await worker.runWebhookWorkerOnce()).toBe(0); // still leased
    await prisma.webhookOutbox.update({ where: { id: row!.id }, data: { nextAttemptAt: new Date(Date.now() - 1) } });
    expect(await worker.runWebhookWorkerOnce()).toBe(1);
    expect((await rowsOf(id))[0]).toMatchObject({ status: "delivered", attempts: 2 });

    await record(userId);
    const [, second] = await rowsOf(id);
    await prisma.webhookOutbox.update({ where: { id: second!.id }, data: { attempts: 10 } });
    await worker.runWebhookWorkerOnce();
    expect((await rowsOf(id))[1]!.status).toBe("failed");
    expect(network.send).toHaveBeenCalledOnce();
  });

  it("ignores a late failure from a sender that lost its lease", async () => {
    const userId = await createUser();
    const { id } = await createEndpoint(userId);
    await record(userId);
    const [row] = await rowsOf(id);
    const newer = new Date(Date.now() + 45_000);
    await deliver.deliverOutboxRow(row!.id, async () => {
      await prisma.webhookOutbox.update({ where: { id: row!.id }, data: { nextAttemptAt: newer } });
      return FAIL;
    });
    expect((await rowsOf(id))[0]).toMatchObject({ status: "pending", nextAttemptAt: newer, lastError: null });
    expect((await endpointRow(id)).consecutiveFailures).toBe(0);
  });

  it("a slow endpoint and a big backlog don't hold up other users", async () => {
    const heavy = await createUser();
    const light = await createUser();
    await createEndpoint(heavy, "slow");
    await createEndpoint(heavy, "busy");
    await createEndpoint(light, "light");
    await Promise.all(Array.from({ length: 8 }, () => record(heavy)));
    await record(light); // newest of all
    const order: Array<string> = [];
    let active = 0;
    let most = 0;
    network.send.mockImplementation(async ({ url }) => {
      const host = new URL(url).hostname.split(".")[0]!;
      order.push(host);
      active += 1;
      most = Math.max(most, active);
      await sleep(host === "slow" ? 400 : 1);
      active -= 1;
      return OK;
    });
    expect(await worker.runWebhookWorkerOnce()).toBe(17);
    expect(order.indexOf("light")).toBeLessThan(3);
    expect(most).toBeLessThanOrEqual(3); // two for heavy, one for light
    expect(order.filter((h, i) => h === "busy" && order[i - 1] === "busy").length).toBeGreaterThan(0);
  });

  it("holds back a failing endpoint's other rows and plans the retry", async () => {
    const userId = await createUser();
    const { id } = await createEndpoint(userId);
    await Promise.all(Array.from({ length: 5 }, () => record(userId)));
    network.send.mockResolvedValue(FAIL);
    expect(await worker.runWebhookWorkerOnce()).toBe(1);
    const rows = await rowsOf(id);
    expect(rows.map((r) => r.attempts).toSorted((a, b) => a - b)).toEqual([0, 0, 0, 0, 1]);
    expect(rows.every((r) => r.nextAttemptAt.getTime() > Date.now() + 15_000)).toBe(true);
    expect(await endpointRow(id)).toMatchObject({ consecutiveFailures: 1, enabled: true });

    network.send.mockResolvedValue(OK);
    await makeDue(id);
    expect(await worker.runWebhookWorkerOnce()).toBe(5);
    expect((await endpointRow(id)).consecutiveFailures).toBe(0);
  });

  it("switches off an endpoint only after a full day of failures", async () => {
    const userId = await createUser();
    const { id } = await createEndpoint(userId);
    await record(userId);
    const [row] = await rowsOf(id);
    // Twelve failures in a row, all within the last hour
    await prisma.webhookEndpoint.update({ where: { id }, data: { consecutiveFailures: 12 } });
    await prisma.webhookDeliveryLog.createMany({
      data: Array.from({ length: 12 }, (_, i) => ({
        outboxId: row!.id,
        endpointId: id,
        attempt: 1,
        error: "HTTP 500",
        createdAt: new Date(Date.now() - i * 60_000),
      })),
    });
    network.send.mockResolvedValue(FAIL);
    await worker.runWebhookWorkerOnce();
    expect(await endpointRow(id)).toMatchObject({ enabled: true, consecutiveFailures: 13 });

    // The same run, but it began yesterday
    const [oldest] = await prisma.webhookDeliveryLog.findMany({ where: { endpointId: id }, orderBy: { createdAt: "asc" } });
    await prisma.webhookDeliveryLog.update({
      where: { id: oldest!.id },
      data: { createdAt: new Date(Date.now() - 25 * HOUR) },
    });
    await record(userId);
    await makeDue(id);
    await worker.runWebhookWorkerOnce();
    expect((await endpointRow(id)).enabled).toBe(false);
    const list = await call(userId, "GET");
    expect(list.json.endpoints[0].disabledReason).toMatch(/kept failing/);
    expect(await prisma.webhookOutbox.count({ where: { endpointId: id, status: "pending" } })).toBe(0);

    const on = await call(userId, "PATCH", `/${id}`, { enabled: true });
    expect(on.json.endpoint).toMatchObject({ enabled: true, disabledReason: null });
    expect((await endpointRow(id)).consecutiveFailures).toBe(0);
  });

  it("drops waiting deliveries when the owner switches the endpoint off", async () => {
    const userId = await createUser();
    const { id } = await createEndpoint(userId);
    await record(userId);
    expect((await call(userId, "PATCH", `/${id}`, { enabled: false })).json.endpoint.enabled).toBe(false);
    expect((await rowsOf(id))[0]!.status).toBe("failed");
    await call(userId, "PATCH", `/${id}`, { enabled: true });
    expect(await worker.runWebhookWorkerOnce()).toBe(0);
  });

  it("copes with the endpoint being deleted during a delivery", async () => {
    const userId = await createUser();
    const { id } = await createEndpoint(userId);
    await record(userId);
    const [row] = await rowsOf(id);
    const result = await deliver.deliverOutboxRow(row!.id, async () => {
      expect((await call(userId, "DELETE", `/${id}`)).status).toBe(204);
      return OK;
    });
    expect(result.ok).toBe(true);
  });

  it("signs with both secrets for 24 hours after a rotation", async () => {
    const userId = await createUser();
    const { id, secret: oldSecret } = await createEndpoint(userId);
    const { secret } = (await call(userId, "POST", `/${id}/rotate-secret`)).json.endpoint;
    const until = (await endpointRow(id)).secondarySecretExpiresAt!.getTime() - Date.now();
    expect(Math.abs(until - 24 * HOUR)).toBeLessThan(60_000);

    const sendOne = async () => {
      await record(userId);
      await worker.runWebhookWorkerOnce();
      const { headers, body } = network.send.mock.lastCall![0];
      const valid = (key: string, header: string) =>
        verifyWebhookSignature({
          secret: key,
          timestamp: headers["X-Readshelf-Timestamp"]!,
          body,
          signatureHeader: headers[header] ?? "",
        });
      return { headers, valid };
    };
    const during = await sendOne();
    expect(during.valid(secret, "X-Readshelf-Signature")).toBe(true);
    expect(during.valid(oldSecret, "X-Readshelf-Signature-Previous")).toBe(true);
    expect(during.headers.Authorization).toBe(`Bearer ${secret}`);

    await prisma.webhookEndpoint.update({
      where: { id },
      data: { secondarySecretExpiresAt: new Date(Date.now() - 1) },
    });
    expect((await sendOne()).headers).not.toHaveProperty("X-Readshelf-Signature-Previous");
  });

  it("keeps other users out", async () => {
    const owner = await createUser();
    const stranger = await createUser();
    const { id } = await createEndpoint(owner);
    const results = await Promise.all([
      call(stranger, "PATCH", `/${id}`, { enabled: false }),
      call(stranger, "POST", `/${id}/rotate-secret`),
      call(stranger, "POST", `/${id}/test`, {}),
      call(stranger, "GET", `/${id}/deliveries`),
      call(stranger, "DELETE", `/${id}`),
    ]);
    expect(results.map((r) => r.status)).toEqual([404, 404, 404, 404, 404]);
  });
});
