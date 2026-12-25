"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { readerApi } from "@/components/reader/reader-api";
import { pendingDeletes } from "@/components/reader/reader-pending-deletes";
import type { Bookmark, Highlight, Note } from "@/lib/api";

export type AnnotationsData = {
  highlights: Array<Highlight>;
  bookmarks: Array<Bookmark>;
  notes: Array<Note>;
};

/** Delta pushed by the multi-device sync poll (D044, D047). */
export type AnnotationsDelta = {
  highlightsUpsert: Array<Highlight>;
  highlightDeletedIds: Array<string>;
  bookmarksUpsert: Array<Bookmark>;
  bookmarkDeletedIds: Array<string>;
  notesUpsert: Array<Note>;
  noteDeletedIds: Array<string>;
};

const NO_DATA: AnnotationsData = { highlights: [], bookmarks: [], notes: [] };

const annotationsKey = (bookId: string) => ["annotations", bookId] as const;

function upsertAndDelete<T extends { id: string }>(
  previous: Array<T>,
  upsert: Array<T>,
  deletedIds: Array<string>,
): Array<T> {
  const map = new Map(previous.map((item) => [item.id, item]));
  for (const id of deletedIds) {map.delete(id);}
  for (const item of upsert) {map.set(item.id, item);}
  return [...map.values()];
}

/** Items waiting for Undo stay hidden until they are deleted or brought back. */
function useHiddenIds(): ReadonlySet<string> {
  return useSyncExternalStore(
    pendingDeletes.subscribe,
    pendingDeletes.getHidden,
    pendingDeletes.getHidden,
  );
}

/**
 * One cache for a book's highlights, bookmarks, and notes. The reader shell and
 * the annotations panel both read it, so a change in one shows in the other.
 */
export function useAnnotations(bookId: string) {
  const queryClient = useQueryClient();
  const hidden = useHiddenIds();

  const query = useQuery({
    queryKey: annotationsKey(bookId),
    queryFn: async (): Promise<AnnotationsData> => {
      const [highlights, bookmarks, notes] = await Promise.all([
        readerApi<{ highlights: Array<Highlight> }>(`/books/${bookId}/highlights`),
        readerApi<{ bookmarks: Array<Bookmark> }>(`/books/${bookId}/bookmarks`),
        readerApi<{ notes: Array<Note> }>(`/books/${bookId}/notes`),
      ]);
      return {
        highlights: highlights.highlights,
        bookmarks: bookmarks.bookmarks,
        notes: notes.notes,
      };
    },
  });

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: annotationsKey(bookId) }),
    [bookId, queryClient],
  );

  /** Apply a sync-poll delta without refetching (falls back to a refetch if unloaded). */
  const merge = useCallback(
    (delta: AnnotationsDelta) => {
      const previous = queryClient.getQueryData<AnnotationsData>(annotationsKey(bookId));
      if (!previous) {
        void invalidate();
        return;
      }
      queryClient.setQueryData<AnnotationsData>(annotationsKey(bookId), {
        highlights: upsertAndDelete(
          previous.highlights,
          delta.highlightsUpsert,
          delta.highlightDeletedIds,
        ),
        bookmarks: upsertAndDelete(
          previous.bookmarks,
          delta.bookmarksUpsert,
          delta.bookmarkDeletedIds,
        ),
        notes: upsertAndDelete(previous.notes, delta.notesUpsert, delta.noteDeletedIds),
      });
    },
    [bookId, invalidate, queryClient],
  );

  const data = query.data ?? NO_DATA;
  const visible = useMemo(() => {
    const shown = (item: { id: string }) => !hidden.has(item.id);
    return hidden.size === 0
      ? data
      : {
          highlights: data.highlights.filter(shown),
          bookmarks: data.bookmarks.filter(shown),
          notes: data.notes.filter(shown),
        };
  }, [data, hidden]);

  return { ...query, ...visible, invalidate, merge };
}

/** Sends waiting deletes when the reader closes and drops deleted items from the cache. */
export function usePendingDeleteFlush() {
  const queryClient = useQueryClient();
  useEffect(() => {
    pendingDeletes.onDeleted = ({ bookId, kind, id }) => {
      queryClient.setQueryData<AnnotationsData>(annotationsKey(bookId), (data) =>
        data
          ? { ...data, [kind]: (data[kind] as Array<{ id: string }>).filter((item) => item.id !== id) }
          : data,
      );
    };
    const flush = () => pendingDeletes.flush();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flush();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [queryClient]);
}
