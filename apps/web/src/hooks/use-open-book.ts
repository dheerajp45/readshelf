"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorText, isSignedOutError, readerApi } from "@/components/reader/reader-api";
import { loadReaderEngine } from "@/components/reader/reader-engine";
import type { ReaderEngine } from "@/components/reader/reader-engine";
import type { ReaderBook } from "@/components/reader/reader-place";
import type { ReaderPlaceStore } from "@/components/reader/reader-place-store";
import type { PlaceSaveQueue } from "@/components/reader/reader-save-queue";
import { downloadBookFile } from "@/lib/download-book";
import type { ProgressPayload, ProgressPosition } from "@/lib/progress";

type SettingsReply = { settings: { preferences: unknown } | null };

export type OpenedBook = {
  book: ReaderBook;
  bytes: ArrayBuffer;
  engine: ReaderEngine;
  /** Where to start; null for a book never opened. */
  start: ProgressPosition | null;
  /** Per-book display settings, or the account defaults. */
  preferences: unknown;
};

export type BookLoad =
  | { phase: "loading"; book: ReaderBook | null; loaded: number; total: number | null }
  | { phase: "open"; opened: OpenedBook }
  | { phase: "error"; book: ReaderBook | null; message: string; signedOut: boolean; cancelled: boolean };

/** Loads details, saved place, settings, the file and its engine. Leaving aborts all of it. */
export function useOpenBook(bookId: string, queue: PlaceSaveQueue, place: ReaderPlaceStore) {
  const [load, setLoad] = useState<BookLoad>({
    phase: "loading",
    book: null,
    loaded: 0,
    total: null,
  });
  const cancelRef = useRef<(() => void) | null>(null);

  const fail = useCallback((error: unknown, cancelled = false) => {
    setLoad((current) => ({
      phase: "error",
      book: current.phase === "open" ? current.opened.book : current.book,
      message: errorText(error, "Couldn't open this book."),
      signedOut: isSignedOutError(error),
      cancelled,
    }));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let left = false;
    cancelRef.current = () => {
      controller.abort();
      fail(new Error("The download was cancelled."), true);
    };

    void (async () => {
      try {
        const settings = (path: string) =>
          readerApi<SettingsReply>(path, { signal }).catch((): SettingsReply => ({ settings: null }));
        const [{ book }, { progress }, account, own] = await Promise.all([
          readerApi<{ book: ReaderBook }>(`/books/${bookId}`, { signal }),
          readerApi<{ progress: ProgressPayload | null }>(`/books/${bookId}/progress`, { signal }),
          settings("/settings/reading"),
          settings(`/books/${bookId}/settings`),
        ]);
        if (signal.aborted) {
          return;
        }
        const start = queue.open(progress);
        place.set({ position: start, furthest: progress?.furthestPosition ?? null });
        setLoad({ phase: "loading", book, loaded: 0, total: null });

        let shownPercent = -1;
        const [file, engine] = await Promise.all([
          downloadBookFile(bookId, {
            signal,
            onProgress: (loaded, total) => {
              const percent = Math.floor((loaded / (total || book.byteSize || 1)) * 100);
              if (percent !== shownPercent && !signal.aborted) {
                shownPercent = percent;
                setLoad({ phase: "loading", book, loaded, total });
              }
            },
          }),
          loadReaderEngine(book.format),
        ]);
        if (signal.aborted) {
          return;
        }
        if (file.format !== book.format) {
          throw new Error("This file doesn't match the book format in your library.");
        }
        setLoad({
          phase: "open",
          opened: {
            book,
            bytes: file.bytes,
            engine,
            start,
            preferences: own.settings?.preferences ?? account.settings?.preferences ?? null,
          },
        });
      } catch (error) {
        if (!signal.aborted && !left) {
          controller.abort(); // stop the other half (file or engine)
          fail(error);
        }
      }
    })();

    return () => {
      left = true;
      cancelRef.current = null;
      controller.abort();
    };
  }, [bookId, fail, place, queue]);

  const cancel = useCallback(() => cancelRef.current?.(), []);
  return { load, cancel, fail };
}
