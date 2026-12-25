"use client";

import { useSyncExternalStore } from "react";
import { api } from "@/lib/api";

/** Long enough for a sleeping server to wake, short enough that nothing hangs forever. */
const REQUEST_TIMEOUT_MS = 45_000;

let signedOut = false;
const listeners = new Set<() => void>();

function setSignedOut(next: boolean) {
  if (signedOut !== next) {
    signedOut = next;
    listeners.forEach((listener) => listener());
  }
}

/** 401 means signed out. Anything else (5xx, no network) is an outage. */
export function isSignedOutError(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && (error as { status?: unknown }).status === 401);
}

/** `api` for the reader: requests can't hang, and a 401 raises the "signed out" notice. */
export async function readerApi<T>(
  path: string,
  { signal, ...options }: Parameters<typeof api>[1] = {},
): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) {
    abort();
  }
  signal?.addEventListener("abort", abort);
  const timer = setTimeout(abort, REQUEST_TIMEOUT_MS);
  try {
    const result = await api<T>(path, { ...options, signal: controller.signal });
    setSignedOut(false);
    return result;
  } catch (error) {
    if (isSignedOutError(error)) {
      setSignedOut(true);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

export function useSignedOut(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => signedOut,
    () => false,
  );
}

export function signInHref(bookId: string): string {
  return `/sign-in?next=${encodeURIComponent(`/read/${bookId}`)}`;
}

export function errorText(error: unknown, fallback: string): string {
  if (isSignedOutError(error)) {
    return "You've been signed out. Sign in, then try again.";
  }
  return error instanceof Error ? error.message : fallback;
}
