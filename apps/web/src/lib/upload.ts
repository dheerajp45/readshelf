import { api, ApiError } from '@/lib/api';
import type { Book } from '@/lib/api';

/**
 * Upload flow (D030, D088) — the file goes straight from the browser to storage:
 *   1. POST /books/upload-request  → server checks quota + email, returns a short-lived signed PUT URL
 *   2. PUT bytes to storage         → progress bar from XHR upload events
 *   3. POST /books/finalize         → server checks the real file, extracts totals, creates the book
 */
export type UploadStage = "requesting" | "uploading" | "processing";

type UploadRequest = {
  uploadId: string;
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
};

export async function uploadBook(
  file: File,
  onProgress: (stage: UploadStage, percent: number) => void,
  signal?: AbortSignal,
): Promise<Book> {
  onProgress("requesting", 0);
  const request = await api<UploadRequest>("/books/upload-request", {
    method: "POST",
    body: { fileName: file.name, size: file.size, rightsAcknowledged: true },
    signal,
  });

  await putWithProgress(request, file, (percent) => onProgress("uploading", percent), signal);

  onProgress("processing", 100);
  const { book } = await api<{ book: Book }>("/books/finalize", {
    method: "POST",
    body: { uploadId: request.uploadId },
    signal,
  });
  return book;
}

function putWithProgress(
  request: UploadRequest,
  file: File,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(request.method, request.uploadUrl);
    for (const [name, value] of Object.entries(request.headers)) {xhr.setRequestHeader(name, value);}

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {onProgress(Math.round((event.loaded / event.total) * 100));}
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {resolve();}
      else {reject(new ApiError(xhr.status, "STORAGE_UPLOAD_FAILED", "The file couldn't be sent to storage. Try again."));}
    };
    xhr.onerror = () =>
      reject(
        new ApiError(
          0,
          "STORAGE_UPLOAD_FAILED",
          "The file couldn't reach storage. Check your connection (or the bucket's CORS settings) and try again.",
        ),
      );
    xhr.onabort = () => reject(new ApiError(0, "UPLOAD_CANCELLED", "Upload cancelled."));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });

    xhr.send(file);
  });
}
