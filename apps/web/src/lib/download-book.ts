import { api } from "@/lib/api";

/** Fetch the whole book file via a short-lived signed URL (D085). */
export async function downloadBookFile(
  bookId: string,
  onProgress?: (loaded: number, total: number | null) => void,
): Promise<{ bytes: ArrayBuffer; format: "pdf" | "epub"; byteSize: number }> {
  const meta = await api<{ url: string; format: "pdf" | "epub"; byteSize: number }>(
    `/books/${bookId}/file-url`,
  );

  const response = await fetch(meta.url);
  if (!response.ok) {
    throw new Error("Couldn't download the book file. Try again.");
  }

  const totalHeader = response.headers.get("content-length");
  const total = totalHeader ? Number(totalHeader) : meta.byteSize || null;

  if (!response.body || !onProgress) {
    const bytes = await response.arrayBuffer();
    onProgress?.(bytes.byteLength, total);
    return { bytes, format: meta.format, byteSize: meta.byteSize };
  }

  const reader = response.body.getReader();
  const chunks: Array<Uint8Array> = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {break;}
    chunks.push(value);
    loaded += value.byteLength;
    onProgress(loaded, total);
  }

  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes: merged.buffer, format: meta.format, byteSize: meta.byteSize };
}
