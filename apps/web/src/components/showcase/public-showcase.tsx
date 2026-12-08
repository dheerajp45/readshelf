"use client";

import { useQuery } from "@tanstack/react-query";
import { BookCover } from "@/components/library/book-cover";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/lib/api";

type PublicBook = {
  id: string;
  title: string;
  author: string | null;
  format: "pdf" | "epub";
  percentComplete: number;
};

type PublicShowcasePayload = {
  profile: { username: string; displayName: string };
  books: Array<PublicBook>;
};

export function PublicShowcase({ username }: { username: string }) {
  const query = useQuery({
    queryKey: ["public-showcase", username],
    queryFn: () => api<PublicShowcasePayload>(`/public/showcase/${encodeURIComponent(username)}`),
    retry: false,
  });

  if (query.isPending) {
    return (
      <div className="grid gap-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
          <Skeleton className="aspect-[2/3] w-full" />
          <Skeleton className="aspect-[2/3] w-full" />
          <Skeleton className="aspect-[2/3] w-full" />
        </div>
      </div>
    );
  }

  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <div className="max-w-lg">
        <h1 className="font-serif text-[28px] font-medium leading-tight">
          {notFound ? "Showcase not found" : "Couldn't load showcase"}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          {notFound
            ? "This profile is off, or that username doesn't exist."
            : query.error instanceof Error
              ? query.error.message
              : "Try again in a moment."}
        </p>
      </div>
    );
  }

  const { profile, books } = query.data;

  return (
    <div>
      <h1 className="font-serif text-[32px] font-medium leading-tight">{profile.displayName}</h1>
      <p className="mt-1 text-sm text-muted-foreground">@{profile.username}</p>

      {books.length === 0 ? (
        <p className="mt-10 text-sm text-muted-foreground">No books on this showcase yet.</p>
      ) : (
        <ul className="mt-10 grid grid-cols-2 gap-x-5 gap-y-10 sm:grid-cols-3 md:grid-cols-4">
          {books.map((book) => (
            <li key={book.id} className="min-w-0">
              <BookCover
                seed={book.id}
                title={book.title}
                author={book.author}
                format={book.format}
              />
              <p className="mt-2 truncate font-serif text-sm font-medium">{book.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {book.author ?? "Unknown author"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {Math.round(book.percentComplete)}% read
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
