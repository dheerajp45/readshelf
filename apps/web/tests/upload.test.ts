import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../src/lib/api";
import { describeUploadError, releaseUpload, UPLOAD_STALL_MS, uploadBook } from "../src/lib/upload";

type Reply = { status: number; body?: unknown };
const fail = (status: number, code: string): Reply => ({ status, body: { error: { code, message: code } } });
const OK_BOOK: Reply = { status: 201, body: { book: { id: "book-1" } } };

let calls: Array<string>;
let requestReplies: Array<Reply>;
let finalizeReplies: Array<Reply>;
let uploads: number;
/** What storage answers to each PUT. "hang" never answers. */
let puts: Array<number | "hang">;

class FakeXhr {
  upload: { onprogress?: (event: unknown) => void } = {};
  status = 0;
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  onloadend?: () => void;
  open(_method: string, url: string) {
    calls.push(`PUT ${url}`);
  }
  setRequestHeader() {}
  send() {
    const next = puts.shift() ?? 200;
    if (next === "hang") {
      return;
    }
    this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
    this.status = next;
    queueMicrotask(() => {
      (next === 0 ? this.onerror : this.onload)?.();
      this.onloadend?.();
    });
  }
  abort() {
    this.onabort?.();
    this.onloadend?.();
  }
}

let fileNumber = 0;
const newFile = () => new File(["%PDF"], `book-${fileNumber++}.pdf`);

beforeEach(() => {
  calls = [];
  requestReplies = [];
  finalizeReplies = [];
  puts = [];
  uploads = 0;
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    init.signal?.throwIfAborted();
    const path = url.replace("/api/v1/books/", "");
    calls.push(`${init.method} ${path}${path === "finalize" ? ` ${JSON.parse(String(init.body)).uploadId}` : ""}`);
    let reply: Reply = { status: 204 };
    if (path === "upload-request") {
      const id = `u${++uploads}`;
      reply = requestReplies.shift() ?? {
        status: 201,
        body: { uploadId: id, uploadUrl: `s3/${id}`, method: "PUT", headers: {} },
      };
    } else if (path === "finalize") {
      reply = finalizeReplies.shift() ?? OK_BOOK;
    }
    return new Response(reply.body ? JSON.stringify(reply.body) : null, { status: reply.status });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("book upload (F16)", () => {
  it("reports real progress", async () => {
    const seen: Array<string> = [];
    await uploadBook(newFile(), (stage, percent) => seen.push(`${stage} ${percent}`));
    expect(seen).toEqual(["requesting 0", "uploading 0", "uploading 25", "processing 100"]);
  });

  it("sends the file again on the same request after the connection drops", async () => {
    const file = newFile();
    puts = [0];
    await expect(uploadBook(file, () => {})).rejects.toMatchObject({ code: "STORAGE_UPLOAD_FAILED" });
    await uploadBook(file, () => {});
    expect(calls).toEqual(["POST upload-request", "PUT s3/u1", "PUT s3/u1", "POST finalize u1"]);
  });

  it("only repeats the check when the file already arrived", async () => {
    const file = newFile();
    finalizeReplies = [fail(502, "HTTP_502")];
    await expect(uploadBook(file, () => {})).rejects.toBeInstanceOf(ApiError);
    await uploadBook(file, () => {});
    expect(calls).toEqual(["POST upload-request", "PUT s3/u1", "POST finalize u1", "POST finalize u1"]);
  });

  it("starts over once when the kept request has expired", async () => {
    const file = newFile();
    finalizeReplies = [fail(502, "HTTP_502"), fail(410, "UPLOAD_EXPIRED")];
    await expect(uploadBook(file, () => {})).rejects.toBeInstanceOf(ApiError);
    await uploadBook(file, () => {});
    expect(calls.slice(3)).toEqual(["POST finalize u1", "POST upload-request", "PUT s3/u2", "POST finalize u2"]);
  });

  it("waits and asks again while the server is busy, without sending the file again", async () => {
    vi.useFakeTimers();
    finalizeReplies = [fail(503, "UPLOAD_BUSY"), fail(503, "UPLOAD_BUSY")];
    const done = uploadBook(newFile(), () => {});
    await vi.advanceTimersByTimeAsync(5000);
    await expect(done).resolves.toEqual({ id: "book-1" });
    expect(calls.filter((call) => call.startsWith("PUT"))).toHaveLength(1);
  });

  it("cancels, then gives the reserved space back once", async () => {
    const file = newFile();
    puts = ["hang"];
    const controller = new AbortController();
    const done = uploadBook(file, () => {}, controller.signal);
    await vi.waitFor(() => expect(calls).toContain("PUT s3/u1"));
    controller.abort();
    await expect(done).rejects.toMatchObject({ code: "UPLOAD_CANCELLED" });
    releaseUpload(file);
    releaseUpload(file);
    expect(calls.filter((call) => call.startsWith("DELETE"))).toEqual(["DELETE uploads/u1"]);
    await uploadBook(file, () => {});
    expect(calls.at(-1)).toBe("POST finalize u2");
  });

  it("stops an upload that no longer moves", async () => {
    vi.useFakeTimers();
    puts = ["hang"];
    const done = expect(uploadBook(newFile(), () => {})).rejects.toMatchObject({
      message: expect.stringContaining("stopped moving"),
    });
    await vi.advanceTimersByTimeAsync(UPLOAD_STALL_MS);
    await done;
  });

  it("says what to do, and offers another try only when it can help", () => {
    expect(describeUploadError(new ApiError(403, "EMAIL_NOT_VERIFIED", "x"))).toMatchObject({
      connectGoogle: true,
      canRetry: true,
    });
    expect(describeUploadError(new ApiError(415, "UNSUPPORTED_FORMAT", "x")).canRetry).toBe(false);
    expect(describeUploadError(new ApiError(409, "LIMIT_REACHED", "Too many books."))).toEqual({
      message: "Too many books.",
      canRetry: true,
    });
    expect(describeUploadError(new ApiError(503, "HTTP_503", "x")).canRetry).toBe(true);
    expect(describeUploadError(new Error("boom")).message).toMatch(/Try again/);
  });
});
