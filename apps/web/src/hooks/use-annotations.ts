"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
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

/**
 * One cache for a book's highlights, bookmarks, and notes. The reader shell and
 * the annotations panel both read it, so a change in one shows in the other.
 */
export function useAnnotations(bookId: string) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["annotations", bookId],
    queryFn: async (): Promise<AnnotationsData> => {
      const [highlights, bookmarks, notes] = await Promise.all([
        api<{ highlights: Array<Highlight> }>(`/books/${bookId}/highlights`),
        api<{ bookmarks: Array<Bookmark> }>(`/books/${bookId}/bookmarks`),
        api<{ notes: Array<Note> }>(`/books/${bookId}/notes`),
      ]);
      return {
        highlights: highlights.highlights,
        bookmarks: bookmarks.bookmarks,
        notes: notes.notes,
      };
    },
  });

  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ["annotations", bookId] }),
    [bookId, queryClient],
  );

  /** Apply a sync-poll delta without refetching (falls back to a refetch if unloaded). */
  const merge = useCallback(
    (delta: AnnotationsDelta) => {
      const previous = queryClient.getQueryData<AnnotationsData>(["annotations", bookId]);
      if (!previous) {
        void invalidate();
        return;
      }
      queryClient.setQueryData<AnnotationsData>(["annotations", bookId], {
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

  return {
    ...query,
    highlights: query.data?.highlights ?? [],
    bookmarks: query.data?.bookmarks ?? [],
    notes: query.data?.notes ?? [],
    invalidate,
    merge,
  };
}
