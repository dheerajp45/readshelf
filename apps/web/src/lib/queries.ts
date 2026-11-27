"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type Book, type Me } from "@/lib/api";

export const queryKeys = {
  me: ["me"] as const,
  books: ["books"] as const,
};

export function useMe() {
  return useQuery({ queryKey: queryKeys.me, queryFn: () => api<Me>("/me") });
}

export function useBooks() {
  return useQuery({
    queryKey: queryKeys.books,
    queryFn: async () => (await api<{ books: Book[] }>("/books")).books,
  });
}

export function useRenameBook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, title, author }: { id: string; title: string; author: string | null }) =>
      api<{ book: Book }>(`/books/${id}`, { method: "PATCH", body: { title, author } }),
    onSuccess: ({ book }) => {
      queryClient.setQueryData<Book[]>(queryKeys.books, (books) =>
        books?.map((b) => (b.id === book.id ? book : b)),
      );
    },
  });
}

export function useDeleteBook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/books/${id}`, { method: "DELETE" }),
    onSuccess: (_data, id) => {
      queryClient.setQueryData<Book[]>(queryKeys.books, (books) => books?.filter((b) => b.id !== id));
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

export async function getDownloadUrl(id: string): Promise<string> {
  const { url } = await api<{ url: string }>(`/books/${id}/file-url`);
  return url;
}
