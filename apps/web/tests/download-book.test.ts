import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("@/lib/api", () => ({
  api: vi.fn(async () => ({ url: "https://files.test/book", format: "pdf", byteSize: 6 })),
}));
import { downloadBookFile } from "@/lib/download-book";

/** Sends the chunks, then stays silent until the request is aborted. */
function serve(chunks: Array<Array<number>>, { finish }: { finish: boolean }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, { signal }: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          chunks.forEach((chunk) => controller.enqueue(new Uint8Array(chunk)));
          if (finish) {
            controller.close();
          }
          signal?.addEventListener("abort", () => controller.error(new DOMException("", "AbortError")));
        },
      });
      return { ok: true, headers: new Headers({ "content-length": "6" }), body };
    }),
  );
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("joins the chunks and reports progress", async () => {
  serve([[1, 2, 3], [4, 5, 6]], { finish: true });
  const onProgress = vi.fn();
  const { bytes } = await downloadBookFile("b", { onProgress });
  expect([...new Uint8Array(bytes)]).toEqual([1, 2, 3, 4, 5, 6]);
  expect(onProgress.mock.calls).toEqual([
    [3, 6],
    [6, 6],
  ]);
});

it("gives up on a stalled download", async () => {
  serve([[1, 2, 3]], { finish: false });
  const result = expect(downloadBookFile("b", { stallMs: 1000 })).rejects.toThrow(
    "The download stopped",
  );
  await vi.advanceTimersByTimeAsync(1100);
  await result;
});

it("stops when cancelled", async () => {
  serve([[1, 2, 3]], { finish: false });
  const controller = new AbortController();
  const result = expect(downloadBookFile("b", { signal: controller.signal })).rejects.toThrow(
    "cancelled",
  );
  await vi.advanceTimersByTimeAsync(10);
  controller.abort();
  await result;
});
