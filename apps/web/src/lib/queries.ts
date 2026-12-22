"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from '@/lib/api';
import type { Book, Me } from '@/lib/api';
import {
  activityBooksKey,
  invalidateActivityAfterBookDelete,
} from '@/lib/activity-queries';
import { ensureDeviceRegistered } from '@/lib/device';
import type { Device } from '@/lib/device';

export const queryKeys = {
  me: ["me"] as const,
  authMethods: ["auth-methods"] as const,
  books: ["books"] as const,
  devices: ["devices"] as const,
};

export function useMe() {
  return useQuery({ queryKey: queryKeys.me, queryFn: () => api<Me>("/me") });
}

export function useBooks() {
  return useQuery({
    queryKey: queryKeys.books,
    queryFn: async () => (await api<{ books: Array<Book> }>("/books")).books,
  });
}

export function useDevices() {
  return useQuery({
    queryKey: queryKeys.devices,
    queryFn: async (): Promise<Array<Device>> => {
      await ensureDeviceRegistered();
      const { devices } = await api<{ devices: Array<Device> }>("/devices");
      return devices;
    },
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

export function useDeleteBook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/books/${id}`, { method: "DELETE" }),
    onSuccess: (_data, id) => {
      queryClient.setQueryData<Array<Book>>(queryKeys.books, (books) => books?.filter((b) => b.id !== id));
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
      invalidateActivityAfterBookDelete(queryClient);
    },
  });
}

export async function getDownloadUrl(id: string): Promise<string> {
  const { url } = await api<{ url: string }>(`/books/${id}/file-url`);
  return url;
}
