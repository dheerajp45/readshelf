/**
 * Tiny client for our Express API. The browser only ever calls /api/* on this origin;
 * Next.js rewrites it to Express (D080), so the session cookie is first-party.
 */

import { readStoredDeviceId } from "@/lib/device-id";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Options = Omit<RequestInit, "body"> & {
  body?: unknown;
  /** Required on annotation / offline-log / session mutations (D045). */
  idempotencyKey?: string;
  /** Send bytes as-is instead of JSON (cover upload, D112). Set Content-Type in `headers`. */
  rawBody?: Blob;
};

export async function api<T>(
  path: string,
  { body, rawBody, headers, idempotencyKey, ...init }: Options = {},
): Promise<T> {
  const deviceId = readStoredDeviceId();
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      ...init,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
        ...(deviceId ? { "X-Device-Id": deviceId } : {}),
        ...headers,
      },
      body: rawBody ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    // D056: be honest that the network is the problem
    throw new ApiError(0, "NETWORK_ERROR", "Can't reach the server. Check your connection and try again.");
  }

  if (response.status === 204) {return undefined as T;}

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (data as { error?: { code?: string; message?: string } } | null)?.error;
    throw new ApiError(
      response.status,
      error?.code ?? `HTTP_${response.status}`,
      error?.message ?? defaultMessage(response.status),
    );
  }
  return data as T;
}

function defaultMessage(status: number): string {
  if (status === 401) {return "Please sign in again.";}
  if (status === 429) {return "Too many requests. Wait a moment and try again.";}
  if (status >= 500) {return "Something went wrong on our side. Try again in a moment.";}
  return "That didn't work. Try again.";
}

// ---------- Types shared with the API responses ----------

export type Book = {
  id: string;
  title: string;
  author: string | null;
  format: "pdf" | "epub";
  byteSize: number;
  totalPages: number | null;
  totalChars: number | null;
  /** Pages in the owner's paper copy, for logging by its page numbers (D114) */
  paperPages?: number | null;
  /** 0–100 from furthest progress; 0 when never opened */
  percentComplete?: number;
  /** Last server-saved place and its update time, supplied by the library endpoint. */
  currentPosition?: unknown;
  progressUpdatedAt?: string | null;
  hasCover?: boolean;
  spineCharCounts?: Array<number>;
  createdAt: string;
  updatedAt: string;
};

export type Me = {
  user: { id: string; name: string; email: string; emailVerified: boolean; createdAt: string };
  library: {
    bookCount: number;
    usedBytes: number;
    quotaBytes: number;
    maxFileBytes: number;
    uploadsEnabled: boolean;
  };
};

export type AuthMethods = {
  hasPassword: boolean;
  hasGoogle: boolean;
  canSetPassword: boolean;
  canChangePassword: boolean;
  canConnectGoogle: boolean;
};

export type HighlightColor = "yellow" | "green" | "blue" | "pink";

export type Highlight = {
  id: string;
  bookId: string;
  position: unknown;
  textSnapshot: string;
  color: HighlightColor;
  createdAt: string;
  updatedAt: string;
};

export type Bookmark = {
  id: string;
  bookId: string;
  position: unknown;
  label: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Note = {
  id: string;
  bookId: string;
  body: string;
  highlightId: string | null;
  position: unknown | null;
  createdAt: string;
  updatedAt: string;
};
