/** WEBHOOKS_ENABLED=false: nothing is queued, sent or editable. No database: any unexpected query throws. */
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const activityCreate = vi.hoisted(() => vi.fn(async () => ({ id: "event-1" })));
vi.mock("../src/env.js", () => ({ env: { WEBHOOKS_ENABLED: false }, isProduction: false }));
vi.mock("../src/db.js", () => ({ prisma: { activityEvent: { create: activityCreate } } }));
vi.mock("../src/middleware/rate-limit.js", () => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => {
    next();
  };
  return { mutationLimiter: pass, webhookTestLimiter: pass };
});
vi.mock("../src/middleware/session.js", () => {
  const pass = (_req: unknown, _res: unknown, next: () => void) => {
    next();
  };
  return { requireSession: pass, requireVerifiedEmail: pass, currentUser: () => ({ id: "user-1" }) };
});

const { errorHandler } = await import("../src/errors.js");
const { chooseNext, runWebhookWorkerOnce, startWebhookWorker } = await import("../src/jobs/webhook-worker.js");
const { webhooksRouter } = await import("../src/routes/webhooks.js");
const { recordEvent } = await import("../src/services/events.js");
const { deliverOutboxRow } = await import("../src/services/webhook-deliver.js");

describe("webhooks switched off", () => {
  let server: Server;
  let base = "";

  beforeAll(async () => {
    server = express().use(express.json()).use("/webhooks", webhooksRouter).use(errorHandler).listen(0);
    await new Promise<void>((resolve) => {
      server.once("listening", () => {
        resolve();
      });
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhooks`;
  });

  afterAll(() => {
    server.close();
  });

  it("lists nothing and says so", async () => {
    const res = await fetch(base);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ enabled: false, endpoints: [] });
  });

  const id = "7b0f0b52-7d1c-4c39-9a53-5f4f3a0c2f11";
  it.each([
    ["GET", "/event-types"],
    ["POST", ""],
    ["PATCH", `/${id}`],
    ["DELETE", `/${id}`],
    ["POST", `/${id}/rotate-secret`],
    ["POST", `/${id}/test`],
    ["GET", `/${id}/deliveries`],
  ])("refuses %s %s", async (method, path) => {
    const res = await fetch(`${base}${path}`, { method });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: "WEBHOOKS_OFF" } });
  });

  it("records events without queueing, and sends nothing", async () => {
    await expect(recordEvent({ userId: "u", type: "note.created", payload: {} })).resolves.toEqual({ id: "event-1" });
    const send = vi.fn();
    expect(await runWebhookWorkerOnce({ send })).toBe(0);
    expect((await deliverOutboxRow("row", send)).ok).toBe(false);
    startWebhookWorker()();
    expect(send).not.toHaveBeenCalled();
  });
});

describe("chooseNext", () => {
  const row = (userId: string, endpointId: string) => ({ id: `${userId}-${endpointId}`, userId, endpointId });

  it("prefers users with nothing in flight, then whoever was served longest ago", () => {
    const due = [row("a", "a2"), row("b", "b1"), row("c", "c1")];
    const served = new Map([
      ["b", 2],
      ["c", 1],
    ]);
    expect(chooseNext(due, [row("a", "a1")], served)?.userId).toBe("c");
  });

  it("sends one at a time per endpoint and two per user", () => {
    expect(chooseNext([row("a", "a1")], [row("a", "a1")], new Map())).toBeNull();
    expect(chooseNext([row("a", "a3")], [row("a", "a1"), row("a", "a2")], new Map())).toBeNull();
    expect(chooseNext([row("a", "a2")], [row("a", "a1")], new Map())?.endpointId).toBe("a2");
  });
});
