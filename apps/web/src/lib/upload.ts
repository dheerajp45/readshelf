import { api, ApiError } from '@/lib/api';
import type { Book } from '@/lib/api';

/**
 * Upload flow (D030, D088) — the file goes straight from the browser to storage:
 *   1. POST /books/upload-request  → server checks quota + email, returns a short-lived signed PUT URL
 *   2. PUT bytes to storage         → progress bar from XHR upload events
 *   3. POST /books/finalize         → server checks the real file, extracts totals, creates the book
 *
 * A request reserves library space. A failed upload keeps its request, so trying again continues
 * from the step that failed. Giving up (cancel, remove, close, leave) releases it with `releaseUpload`.
 */
export type UploadStage = "requesting" | "uploading" | "processing";

type UploadRequest = {
  uploadId: string;
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
};

type Ticket = {
  request: UploadRequest;
  receivedAt: number;
  /** The whole file reached storage, so only step 3 is left. */
  sent: boolean;
};

/** The signed PUT link works for 10 minutes; leave a minute to start sending. */
const LINK_REUSE_MS = 9 * 60_000;
/** The reservation lasts 15 minutes. */
const TICKET_REUSE_MS = 14 * 60_000;
/** No bytes moving for this long means the connection is gone, even if the browser hasn't noticed. */
export const UPLOAD_STALL_MS = 60_000;

const tickets = new Map<string, Ticket>();

const ticketKey = (file: File) => `${file.name}|${file.size}|${file.lastModified}`;

function reusableTicket(key: string): Ticket | null {
  const ticket = tickets.get(key);
  if (!ticket) {
    return null;
  }
  const age = Date.now() - ticket.receivedAt;
  if (age < (ticket.sent ? TICKET_REUSE_MS : LINK_REUSE_MS)) {
    return ticket;
  }
  tickets.delete(key);
  return null;
}

/** Give back the space an unfinished upload reserved. Best effort: it also expires by itself. */
export function releaseUpload(file: File) {
  const key = ticketKey(file);
  const ticket = tickets.get(key);
  if (!ticket) {
    return;
  }
  tickets.delete(key);
  // keepalive: this also runs while the page is closing
  api<void>(`/books/uploads/${ticket.request.uploadId}`, { method: "DELETE", keepalive: true }).catch(
    () => {},
  );
}

const cancelled = () => new ApiError(0, "UPLOAD_CANCELLED", "Upload cancelled.");

export async function uploadBook(
  file: File,
  onProgress: (stage: UploadStage, percent: number) => void,
  signal?: AbortSignal,
): Promise<Book> {
  const key = ticketKey(file);
  const resumed = reusableTicket(key);
  try {
    return await runUpload(key, file, resumed, onProgress, signal);
  } catch (error) {
    // The kept request no longer works, so start over once with a new one.
    if (resumed && !signal?.aborted && !tickets.has(key) && isStaleTicket(error)) {
      return await runUpload(key, file, null, onProgress, signal);
    }
    throw error;
  }
}

function isStaleTicket(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === "UPLOAD_NOT_FOUND" ||
      error.code === "UPLOAD_EXPIRED" ||
      (error.code === "STORAGE_UPLOAD_FAILED" && error.status === 403))
  );
}

async function runUpload(
  key: string,
  file: File,
  resumed: Ticket | null,
  onProgress: (stage: UploadStage, percent: number) => void,
  signal?: AbortSignal,
): Promise<Book> {
  let ticket = resumed;
  try {
    if (!ticket) {
      onProgress("requesting", 0);
      const request = await api<UploadRequest>("/books/upload-request", {
        method: "POST",
        body: { fileName: file.name, size: file.size, rightsAcknowledged: true },
        signal,
      });
      ticket = { request, receivedAt: Date.now(), sent: false };
      tickets.set(key, ticket);
    }

    if (!ticket.sent) {
      onProgress("uploading", 0);
      await putWithProgress(ticket.request, file, (percent) => onProgress("uploading", percent), signal);
      ticket.sent = true;
    }

    onProgress("processing", 100);
    const book = await finalize(ticket.request.uploadId, signal);
    tickets.delete(key);
    return book;
  } catch (error) {
    if (signal?.aborted) {
      throw cancelled();
    }
    if (ticket) {
      settleTicket(key, ticket, error);
    }
    throw error;
  }
}

/** Decide what a failure leaves behind: something to continue from, or nothing. */
function settleTicket(key: string, ticket: Ticket, error: unknown) {
  if (!(error instanceof ApiError)) {
    return;
  }
  if (error.code === "UPLOAD_MISSING_FILE") {
    ticket.sent = false;
    return;
  }
  if (isStaleTicket(error) || (ticket.sent && [410, 413, 415, 422].includes(error.status))) {
    tickets.delete(key);
  }
}

const BUSY_WAITS_MS = [2000, 3000, 5000, 8000, 10_000, 15_000, 15_000];

/** The server checks one book at a time. Asking again with the same id is safe. */
async function finalize(uploadId: string, signal?: AbortSignal): Promise<Book> {
  for (let attempt = 0; ; attempt++) {
    try {
      const { book } = await api<{ book: Book }>("/books/finalize", {
        method: "POST",
        body: { uploadId },
        signal,
      });
      return book;
    } catch (error) {
      const busy = error instanceof ApiError && error.code === "UPLOAD_BUSY";
      if (!busy || signal?.aborted || attempt >= BUSY_WAITS_MS.length) {
        throw error;
      }
      await new Promise((resolve) => {
        setTimeout(resolve, BUSY_WAITS_MS[attempt]);
      });
    }
  }
}

function putWithProgress(
  request: UploadRequest,
  file: File,
  onProgress: (percent: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(cancelled());
      return;
    }
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    let stalled = false;
    let timer: ReturnType<typeof setTimeout>;
    const watch = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        stalled = true;
        xhr.abort();
      }, UPLOAD_STALL_MS);
    };
    const fail = (status: number, message: string) =>
      reject(new ApiError(status, "STORAGE_UPLOAD_FAILED", message));

    xhr.open(request.method, request.uploadUrl);
    for (const [name, value] of Object.entries(request.headers)) {xhr.setRequestHeader(name, value);}

    xhr.upload.onprogress = (event) => {
      watch();
      if (event.lengthComputable) {onProgress(Math.floor((event.loaded / event.total) * 100));}
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {resolve();}
      else {fail(xhr.status, "Storage didn't accept the file. Try again.");}
    };
    xhr.onerror = () => fail(0, "The connection dropped while sending the file. Check it, then try again.");
    xhr.onabort = () => {
      if (stalled) {fail(0, "The upload stopped moving. Check your connection, then try again.");}
      else {reject(cancelled());}
    };
    xhr.onloadend = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    };
    signal?.addEventListener("abort", abort, { once: true });

    watch();
    xhr.send(file);
  });
}

export type UploadProblem = {
  message: string;
  /** Trying the same file again could work. */
  canRetry: boolean;
  /** The fix is in Settings: connect a Google account. */
  connectGoogle?: boolean;
};

/** What went wrong, and what to do about it. */
export function describeUploadError(error: unknown): UploadProblem {
  if (!(error instanceof ApiError)) {
    return { message: "The upload stopped unexpectedly. Try again.", canRetry: true };
  }
  switch (error.code) {
    case "UPLOAD_CANCELLED":
      return { message: "Cancelled. Nothing was added.", canRetry: true };
    case "EMAIL_NOT_VERIFIED":
      return {
        message: "Connect Google in Settings to turn on uploads, then try again.",
        canRetry: true,
        connectGoogle: true,
      };
    case "UPLOAD_BUSY":
      return { message: "The server is busy with other books. Try again in a minute.", canRetry: true };
    case "UNAUTHENTICATED":
      return { message: "You're signed out. Sign in again, then add the file.", canRetry: false };
    case "UPLOAD_MISSING_FILE":
      return { message: "The file didn't reach storage. Try again.", canRetry: true };
    default:
      return {
        message: error.message,
        // A 4xx about the file itself won't change; the rest can.
        canRetry: ![400, 403, 413, 415, 422].includes(error.status) || error.code === "STORAGE_UPLOAD_FAILED",
      };
  }
}
