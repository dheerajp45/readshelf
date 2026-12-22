"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Loader2 } from "lucide-react";
import {
  SettingsPanel,
  SettingsRow,
  SettingsSwitch,
} from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
const activitySettingsKey = ["activity-settings"] as const;

type ActivitySettings = {
  readingTimezone: string | null;
  shareReadingActivity: boolean;
  showcaseEnabled: boolean;
};

type Status =
  | { kind: "saved"; message: string }
  | { kind: "error"; message: string }
  | null;

export function ShowcasePanel() {
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: showcaseQueryKey,
    queryFn: () => api<ShowcasePayload>("/showcase"),
  });
  const activitySettings = useQuery({
    queryKey: activitySettingsKey,
    queryFn: () => api<ActivitySettings>("/activity/settings"),
  });
  const [usernameDraft, setUsernameDraft] = useState<string | null>(null);
  const [busyBookId, setBusyBookId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    if (status?.kind !== "saved") {
      return;
    }
    const timer = window.setTimeout(() => setStatus(null), 2500);
    return () => window.clearTimeout(timer);
  }, [status]);

  const saveProfile = useMutation({
    mutationFn: (body: { enabled?: boolean; username?: string | null }) =>
      api<{ showcase: ShowcasePayload["showcase"] }>("/showcase", {
        method: "PATCH",
        body,
      }),
    onMutate: () => setStatus(null),
    onSuccess: async (result, body) => {
      // Sharing activity only works while the showcase is on — turn it off with the shelf.
      if (body.enabled === false && activitySettings.data?.shareReadingActivity) {
        try {
          await api("/activity/settings", {
            method: "PATCH",
            body: { shareReadingActivity: false },
          });
        } catch {
          // Showcase already saved; sharing can be corrected on retry.
        }
      }
      setStatus({ kind: "saved", message: "Saved" });
      void queryClient.invalidateQueries({ queryKey: showcaseQueryKey });
      void queryClient.invalidateQueries({ queryKey: activitySettingsKey });
    },
    onError: (err) => {
      setStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "Couldn't update the public shelf.",
      });
    },
  });

  const saveShare = useMutation({
    mutationFn: (shareReadingActivity: boolean) =>
      api<ActivitySettings>("/activity/settings", {
        method: "PATCH",
        body: { shareReadingActivity },
      }),
    onMutate: () => setStatus(null),
    onSuccess: () => {
      setStatus({ kind: "saved", message: "Saved" });
      void queryClient.invalidateQueries({ queryKey: activitySettingsKey });
    },
    onError: (err) => {
      setStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "Couldn't update activity sharing.",
      });
    },
  });

  const data = list.data;
  const usernameValue =
    usernameDraft !== null ? usernameDraft : (data?.showcase.username ?? "");

  async function toggleBook(book: ShowcaseBook, visible: boolean) {
    if (busyBookId) {
      return;
    }
    setBusyBookId(book.id);
    setStatus(null);
    try {
      await api(`/books/${book.id}/showcase`, {
        method: "PATCH",
        body: { visible },
      });
      setStatus({ kind: "saved", message: "Saved" });
      void queryClient.invalidateQueries({ queryKey: showcaseQueryKey });
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "Couldn't update that book.",
      });
    } finally {
      setBusyBookId(null);
    }
  }

  function publicUrl(username: string) {
    if (typeof window === "undefined") {
      return `/u/${username}`;
    }
    return `${window.location.origin}/u/${username}`;
  }

  if (list.isPending) {
    return (
      <SettingsPanel>
        <div className="space-y-3 px-5 py-5 sm:px-6">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3.5 w-64" />
          <Skeleton className="h-11 w-full" />
        </div>
      </SettingsPanel>
    );
  }

  if (list.isError) {
    return (
      <SettingsPanel>
        <div className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="text-[15px] font-medium">Couldn&apos;t load public shelf settings</p>
            <p className="text-muted-foreground mt-0.5 text-[13.5px]">
              {list.error instanceof Error ? list.error.message : "Check your connection and retry."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0 px-4"
            onClick={() => void list.refetch()}
          >
            Retry
          </Button>
        </div>
      </SettingsPanel>
    );
  }

  if (!data) {
    return null;
  }

  const { showcase, books } = data;
  const link = showcase.username ? publicUrl(showcase.username) : null;
  const saving = saveProfile.isPending || busyBookId !== null;

  return (
    <SettingsPanel>
      <SettingsRow
        label="Public shelf"
        description="Off by default. When off, your profile and every book stay private."
      >
        <div className="flex items-center justify-end">
          <SettingsSwitch
            label="Public shelf"
            checked={showcase.enabled}
            disabled={saveProfile.isPending}
            onChange={(enabled) => saveProfile.mutate({ enabled })}
          />
        </div>
      </SettingsRow>

      <SettingsRow
        label="Share reading activity"
        description="Share reading time, streaks, and the activity calendar on your public shelf. Private-book activity stays anonymous. Completed-book and saved-progress analytics remain private."
      >
        <div className="flex items-center justify-end">
          <SettingsSwitch
            label="Share reading activity"
            checked={Boolean(activitySettings.data?.shareReadingActivity)}
            disabled={
              saveShare.isPending ||
              activitySettings.isPending ||
              !showcase.enabled
            }
            onChange={(shareReadingActivity) => saveShare.mutate(shareReadingActivity)}
          />
        </div>
      </SettingsRow>

      <div className="border-b px-5 py-4 sm:px-6">
        <Label htmlFor="showcase-username" className="text-[15px]">
          Shelf address
        </Label>
        <p className="text-muted-foreground mt-0.5 text-[13.5px] leading-[1.55]">
          Lowercase letters, numbers, and underscores. This is the name in your public link.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Input
            id="showcase-username"
            value={usernameValue}
            onChange={(event) => setUsernameDraft(event.target.value.toLowerCase())}
            placeholder="your_name"
            autoComplete="off"
            spellCheck={false}
            className="h-11 flex-1"
          />
          <Button
            type="button"
            className="min-h-11 shrink-0 px-4"
            disabled={
              saveProfile.isPending || usernameValue.trim() === (showcase.username ?? "")
            }
            onClick={() =>
              saveProfile.mutate(
                { username: usernameValue.trim() || null },
                { onSuccess: () => setUsernameDraft(null) },
              )
            }
          >
            {saveProfile.isPending ? <Loader2 className="animate-spin" /> : null}
            Save address
          </Button>
        </div>
        {link ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="bg-secondary/60 min-w-0 flex-1 truncate rounded-md px-3 py-2 text-[12.5px]">
              {link}
            </code>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 px-3"
              onClick={() => {
                void navigator.clipboard.writeText(link);
                setStatus({ kind: "saved", message: "Link copied" });
              }}
            >
              <Copy className="size-4" />
              Copy
            </Button>
            <Button type="button" variant="outline" className="min-h-11 px-3" asChild>
              <a href={link} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" />
                Open
              </a>
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground mt-3 text-[13px]">
            Choose an address to get a public link.
          </p>
        )}
      </div>

      <div className="border-b px-5 py-4 sm:px-6">
        <p className="text-[15px] font-medium">Books on the public shelf</p>
        <p className="text-muted-foreground mt-0.5 text-[13.5px] leading-[1.55]">
          {showcase.enabled
            ? "Tick a book to show its cover and reading progress publicly."
            : "Turn the public shelf on to choose books."}
        </p>
      </div>

      {books.length === 0 ? (
        <p className="text-muted-foreground px-5 py-4 text-[13.5px] sm:px-6">
          Upload a book first, then choose it here.
        </p>
      ) : (
        books.map((book) => (
          <div
            key={book.id}
            className="flex items-center gap-3 border-b px-5 py-3 last:border-b-0 sm:px-6"
          >
            <Checkbox
              id={`showcase-book-${book.id}`}
              checked={book.showcaseVisible}
              disabled={busyBookId === book.id || !showcase.enabled}
              onCheckedChange={(checked) => void toggleBook(book, checked === true)}
            />
            <Label
              htmlFor={`showcase-book-${book.id}`}
              className="min-w-0 flex-1 cursor-pointer flex-col items-start gap-0 leading-tight"
            >
              <span className="block truncate text-[14px] font-medium">{book.title}</span>
              <span className="text-muted-foreground mt-0.5 block text-[12.5px] font-normal">
                {book.author ?? "Unknown author"} · {Math.round(book.percentComplete)}%
              </span>
            </Label>
            {busyBookId === book.id ? (
              <Loader2 className="text-muted-foreground size-4 animate-spin" aria-label="Saving" />
            ) : null}
          </div>
        ))
      )}

      <div
        role="status"
        aria-live="polite"
        className="bg-secondary/40 min-h-11 border-t px-5 py-3 text-[13px] sm:px-6"
      >
        {saving ? (
          <span className="text-muted-foreground">Saving…</span>
        ) : status?.kind === "saved" ? (
          <span className="text-muted-foreground">{status.message}</span>
        ) : status?.kind === "error" ? (
          <span className="text-destructive" role="alert">
            {status.message} Your changes were not saved.
          </span>
        ) : (
          <span className="text-muted-foreground">
            Only books you tick here appear in public.
          </span>
        )}
      </div>
    </SettingsPanel>
  );
}
