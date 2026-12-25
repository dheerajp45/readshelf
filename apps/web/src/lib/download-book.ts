import { api } from "@/lib/api";

/** Give up when no bytes arrive for this long; a slow but moving download is fine. */
export const DOWNLOAD_STALL_MS = 30_000;

type Options = {
  onProgress?: (loaded: number, total: number | null) => void;
  /** Aborting cancels the download and drops what was fetched. */
  signal?: AbortSignal;
  stallMs?: number;
};

/** Fetch the whole book file via a short-lived signed URL (D085). */
export async function downloadBookFile(
  bookId: string,
  { onProgress, signal, stallMs = DOWNLOAD_STALL_MS }: Options = {},
): Promise<{ bytes: ArrayBuffer; format: "pdf" | "epub"; byteSize: number }> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  let stalled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const watch = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      stalled = true;
      controller.abort();
    }, stallMs);
  };
  if (signal?.aborted) {
    cancel();
  }
  signal?.addEventListener("abort", cancel);

  try {
    watch();
    const meta = await api<{ url: string; format: "pdf" | "epub"; byteSize: number }>(
      `/books/${bookId}/file-url`,
      { signal: controller.signal },
    );
    watch();
    const response = await fetch(meta.url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error("Couldn't download the book file. Try again.");
    }
    const totalHeader = response.headers.get("content-length");
    const total = totalHeader ? Number(totalHeader) : meta.byteSize || null;

    if (!response.body) {
      const bytes = await response.arrayBuffer();
      onProgress?.(bytes.byteLength, total);
      return { bytes, format: meta.format, byteSize: meta.byteSize };
    }

    const reader = response.body.getReader();
    const chunks: Array<Uint8Array> = [];
    let loaded = 0;
    for (;;) {
      watch();
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      chunks.push(value);
      loaded += value.byteLength;
      onProgress?.(loaded, total);
    }

    const merged = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { bytes: merged.buffer, format: meta.format, byteSize: meta.byteSize };
  } catch (error) {
    if (signal?.aborted) {
      throw new Error("Download cancelled.", { cause: error });
    }
    if (stalled) {
      throw new Error("The download stopped. Check your connection and try again.", {
        cause: error,
      });
    }
    if (error instanceof TypeError) {
      throw new Error("The download was interrupted. Check your connection and try again.", {
        cause: error,
      });
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
