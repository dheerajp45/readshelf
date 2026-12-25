"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { readerApi } from "@/components/reader/reader-api";

/** Serializes book preference writes; leaving the reader flushes the latest change. */
export function useReaderDisplaySaver(bookId: string) {
  const [error, setError] = useState(false);
  const pending = useRef<Record<string, unknown> | null>(null);
  const revision = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef(Promise.resolve());

  const flush = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
    }
    const preferences = pending.current;
    if (!preferences) {
      return;
    }
    pending.current = null;
    const version = revision.current;
    chain.current = chain.current.then(async () => {
      try {
        await readerApi(`/books/${bookId}/settings`, {
          method: "PUT",
          body: { preferences },
          keepalive: true,
        });
        if (version === revision.current) {
          setError(false);
        }
      } catch {
        if (version === revision.current) {
          pending.current = preferences;
          setError(true);
        }
      }
    });
  }, [bookId]);

  const schedule = useCallback(
    (preferences: Record<string, unknown>) => {
      pending.current = preferences;
      revision.current += 1;
      setError(false);
      if (timer.current) {
        clearTimeout(timer.current);
      }
      timer.current = setTimeout(flush, 600);
    },
    [flush],
  );

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        flush();
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  return { schedule, error, retry: flush };
}
