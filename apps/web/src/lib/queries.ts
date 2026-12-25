"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from '@/lib/api';
import type { Book, Me } from '@/lib/api';
import {
  activityBooksKey,
  invalidateActivityAfterBookDelete,
} from '@/lib/activity-queries';

export const queryKeys = {
  me: ["me"] as const,
  authMethods: ["auth-methods"] as const,
  books: ["books"] as const,
  devices: ["devices"] as const,
  coverUrl: (id: string) => ["book-cover-url", id] as const,
};

/** Retry a lost connection or a server error twice. Never a 4xx: asking again changes nothing. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2 || !(error instanceof ApiError)) {
    return false;
  }
  return error.status === 0 || error.status >= 500;
}

/** 0.8-1.2 s, then 1.6-2.4 s. The spread keeps many browsers from retrying in step. */
export function queryRetryDelay(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, 10_000) * (0.8 + Math.random() * 0.4);
}

export function useMe() {
  return useQuery({ queryKey: queryKeys.me, queryFn: () => api<Me>("/me") });
}

export function useBooks() {
  return useQuery({
    queryKey: queryKeys.books,
    queryFn: async () => (await api<{ books: Array<Book> }>("/books")).books,
  });
}

export function useRenameBook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title, author }: { id: string; title: string; author: string | null }) =>
      api<{ book: Book }>(`/books/${id}`, { method: "PATCH", body: { title, author } }),
    onSuccess: ({ book }) => {
      queryClient.setQueryData<Array<Book>>(queryKeys.books, (books) =>
        books?.map((b) => (b.id === book.id ? { ...b, ...book } : b)),
      );
      void queryClient.invalidateQueries({ queryKey: activityBooksKey });
    },
  });
}

/** D112: same rules the API enforces, checked first so the message is instant. */
export const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MAX_COVER_BYTES = 2 * 1024 * 1024;

/** Upload or replace (`file`), or remove (`null`) a book's custom cover. */
export function useSetBookCover() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File | null }) => {
      if (!file) {
        await api<void>(`/books/${id}/cover`, { method: "DELETE" });
        return { id, hasCover: false };
      }
      await api<{ book: Book }>(`/books/${id}/cover`, {
        method: "PUT",
        rawBody: file,
        headers: { "Content-Type": file.type || "application/octet-stream" },
      });
      return { id, hasCover: true };
    },
    onSuccess: ({ id, hasCover }) => {
      queryClient.setQueryData<Array<Book>>(queryKeys.books, (books) =>
        // The old link points at the old picture; the refetch below brings the new one
        books?.map((b) => (b.id === id ? { ...b, hasCover, coverUrl: null } : b)),
      );
      queryClient.removeQueries({ queryKey: queryKeys.coverUrl(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.books });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      void queryClient.invalidateQueries({ queryKey: activityBooksKey });
    },
  });
}

export function useDeleteBook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/books/${id}`, { method: "DELETE" }),
    onSuccess: (_data, id) => {
      queryClient.setQueryData<Array<Book>>(queryKeys.books, (books) => books?.filter((b) => b.id !== id));
      queryClient.removeQueries({ queryKey: queryKeys.coverUrl(id) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      invalidateActivityAfterBookDelete(queryClient);
    },
  });
}

export async function getDownloadUrl(id: string): Promise<string> {
  const { url } = await api<{ url: string }>(`/books/${id}/file-url`);
  return url;
}

export async function getCoverUrl(id: string): Promise<{ url: string; expiresAt: string }> {
  return api<{ url: string; expiresAt: string }>(`/books/${id}/cover-url`);
}

/** Same stored picture? Only the signature after "?" changes when a link is renewed. */
export function isSameCover(a: string, b: string): boolean {
  return a.split("?")[0] === b.split("?")[0];
}
