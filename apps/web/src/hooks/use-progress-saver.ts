"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { readerApi } from "@/components/reader/reader-api";
import { PlaceSaveQueue } from "@/components/reader/reader-save-queue";
import type { SaveState } from "@/components/reader/reader-save-queue";
import { invalidateActivityAfterProgress } from "@/lib/activity-queries";
import { readStoredDeviceId } from "@/lib/device-id";
import type { ProgressPayload } from "@/lib/progress";

export type ReadingIntent = "read" | "skim";

/**
 * Debounced progress writes (D022, D050, D102). The save state lives in the queue, not in React
 * state, so a save never re-renders the book; read it with `useSaveState`.
 */
export function useProgressSaver(bookId: string) {
  const queryClient = useQueryClient();
  const [queue] = useState(
    () =>
      new PlaceSaveQueue({
        bookId,
        // keepalive: the request survives leaving the page
        send: (write) =>
          readerApi(`/books/${bookId}/progress`, { method: "PUT", body: write, keepalive: true }),
        fetchServer: async () =>
          (await readerApi<{ progress: ProgressPayload | null }>(`/books/${bookId}/progress`))
            .progress,
        selfDeviceId: readStoredDeviceId,
        onSaved: () => invalidateActivityAfterProgress(queryClient),
      }),
  );
  const [intent, setIntentState] = useState<ReadingIntent>("read");
  const intentRef = useRef<ReadingIntent>("read");

  useEffect(() => queue.attach(), [queue]);

  const setIntent = useCallback(
    (next: ReadingIntent) => {
      // Pages read before Skim still count as read.
      void queue.flush();
      intentRef.current = next;
      setIntentState(next);
    },
    [queue],
  );

  return { queue, intent, intentRef, setIntent };
}

export function useSaveState(queue: PlaceSaveQueue): SaveState {
  return useSyncExternalStore(queue.subscribe, queue.getState, queue.getState);
}
