import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SubmissionKeys } from "@/lib/idempotency";

const failure = (status: number, code = "X") => Object.assign(new Error(code), { status, code });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it.each([0, 401, 429, 500, 503])("reuses the key after a %i failure", async (status) => {
  const keys = new SubmissionKeys();
  const used: Array<string> = [];
  const send = (error?: unknown) =>
    keys.send({ page: 3 }, async (key) => {
      used.push(key);
      if (error) {
        throw error;
      }
    });
  await expect(send(failure(status))).rejects.toThrow();
  await send();
  await send();
  expect(used[1]).toBe(used[0]);
  expect(used[2]).not.toBe(used[0]); // saved, so the next one is a new log
});

it("uses a new key for changed content and after a refusal", async () => {
  const keys = new SubmissionKeys();
  const used: Array<string> = [];
  const send = (page: number, error?: unknown) =>
    keys
      .send({ page }, async (key) => {
        used.push(key);
        if (error) {
          throw error;
        }
      })
      .catch(() => {});
  await send(1, failure(0));
  await send(2, failure(409, "LIMIT_REACHED"));
  await send(2);
  await send(1);
  expect(new Set(used).size).toBe(3);
  expect(used[3]).toBe(used[0]);
});

it("waits while the first request is still running", async () => {
  const keys = new SubmissionKeys();
  const used: Array<string> = [];
  const result = keys.send("log", async (key) => {
    used.push(key);
    if (used.length < 3) {
      throw failure(409, "IDEMPOTENCY_IN_PROGRESS");
    }
    return "saved";
  });
  await vi.runAllTimersAsync();
  await expect(result).resolves.toBe("saved");
  expect(new Set(used).size).toBe(1);
});

it("carries unfinished keys over to a restored draft", async () => {
  const keys = new SubmissionKeys();
  let first = "";
  await keys
    .send("note", async (key) => {
      first = key;
      throw failure(0);
    })
    .catch(() => {});
  await new SubmissionKeys(keys.entries()).send("note", async (key) => expect(key).toBe(first));
});
