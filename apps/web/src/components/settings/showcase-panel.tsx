"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";

type ShowcaseBook = {
  id: string;
  title: string;
  author: string | null;
  format: "pdf" | "epub";
  showcaseVisible: boolean;
  percentComplete: number;
};

type ShowcasePayload = {
  showcase: {
    enabled: boolean;
    username: string | null;
    displayName: string;
  };
  books: Array<ShowcaseBook>;
};

const showcaseQueryKey = ["showcase"] as const;

export function ShowcasePanel() {
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: showcaseQueryKey,
    queryFn: () => api<ShowcasePayload>("/showcase"),
  });
  const [usernameDraft, setUsernameDraft] = useState<string | null>(null);
  const [busyBookId, setBusyBookId] = useState<string | null>(null);

  const saveProfile = useMutation({
    mutationFn: (body: { enabled?: boolean; username?: string | null }) =>
      api<{ showcase: ShowcasePayload["showcase"] }>("/showcase", {
        method: "PATCH",
        body,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: showcaseQueryKey });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Couldn't update showcase."),
  });

  const data = list.data;
  const usernameValue =
    usernameDraft !== null ? usernameDraft : (data?.showcase.username ?? "");

  async function toggleBook(book: ShowcaseBook, visible: boolean) {
    if (busyBookId) {return;}
    setBusyBookId(book.id);
    try {
      await api(`/books/${book.id}/showcase`, {
        method: "PATCH",
        body: { visible },
      });
      void queryClient.invalidateQueries({ queryKey: showcaseQueryKey });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't update book.");
    } finally {
      setBusyBookId(null);
    }
  }

  function publicUrl(username: string) {
    if (typeof window === "undefined") {return `/u/${username}`;}
    return `${window.location.origin}/u/${username}`;
  }

  if (list.isPending) {return <Skeleton className="h-40 w-full" />;}
  if (list.isError) {
    return (
      <p className="text-sm text-destructive">
        {list.error instanceof Error ? list.error.message : "Couldn't load showcase settings."}
      </p>
    );
  }
  if (!data) {return null;}

  const { showcase, books } = data;
  const link = showcase.username ? publicUrl(showcase.username) : null;

  return (
    <div className="grid gap-6">
      <p className="text-sm text-muted-foreground">
        Optional public page of books you choose. Off by default. Shows covers and reading progress
        only — highlights and notes stay private.
      </p>

      <div className="grid max-w-md gap-3">
        <Field
          id="showcaseUsername"
          label="Username"
          value={usernameValue}
          onChange={(e) => setUsernameDraft(e.target.value.toLowerCase())}
          placeholder="your_name"
          autoComplete="off"
          spellCheck={false}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            disabled={saveProfile.isPending || usernameValue.trim() === (showcase.username ?? "")}
            onClick={() => {
              saveProfile.mutate(
                { username: usernameValue.trim() || null },
                {
                  onSuccess: () => {
                    setUsernameDraft(null);
                    toast.success("Username saved.");
                  },
                },
              );
            }}
          >
            {saveProfile.isPending ? <Loader2 className="animate-spin" /> : null}
            Save username
          </Button>
          {link ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(link);
                  toast.success("Link copied.");
                }}
              >
                <Copy className="size-4" />
                Copy link
              </Button>
              <Button type="button" size="sm" variant="outline" asChild>
                <a href={link} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" />
                  Open
                </a>
              </Button>
            </>
          ) : null}
        </div>
        {link ? (
          <p className="truncate font-mono text-xs text-muted-foreground">{link}</p>
        ) : (
          <p className="text-xs text-muted-foreground">Pick a username to get a public link.</p>
        )}
      </div>

      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={showcase.enabled}
          disabled={saveProfile.isPending}
          onCheckedChange={(checked) => {
            const enabled = checked === true;
            saveProfile.mutate(
              { enabled },
              {
                onSuccess: () =>
                  toast.success(enabled ? "Showcase is on." : "Showcase is off."),
              },
            );
          }}
        />
        <span>Show my public profile</span>
      </label>

      <div>
        <h3 className="mb-2 text-sm font-medium">Books on the showcase</h3>
        {books.length === 0 ? (
          <p className="text-sm text-muted-foreground">Upload a book first, then opt it in here.</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {books.map((book) => (
              <li key={book.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                <Checkbox
                  checked={book.showcaseVisible}
                  disabled={busyBookId === book.id || !showcase.enabled}
                  onCheckedChange={(checked) => void toggleBook(book, checked === true)}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{book.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {book.author ?? "Unknown author"} · {Math.round(book.percentComplete)}%
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {!showcase.enabled ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Turn the profile on to change which books appear.
          </p>
        ) : null}
      </div>
    </div>
  );
}
