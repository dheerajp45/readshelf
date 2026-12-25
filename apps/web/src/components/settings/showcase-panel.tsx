"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, CircleAlert, Copy, Globe, Loader2, RefreshCw } from "lucide-react";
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
import { copyText } from "@/lib/copy-text";
import { cn } from "@/lib/utils";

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
const COLLAPSED_BOOK_LIMIT = 5;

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
  const [showAllBooks, setShowAllBooks] = useState(false);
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
    onSuccess: async (_result, body) => {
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
        message: err instanceof Error ? err.message : "Couldn't update the public shelf. Try again.",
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
        <div className="space-y-3 px-4 py-5 sm:px-5 lg:px-0">
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="h-3 w-64" />
          <Skeleton className="h-9 w-full" />
        </div>
      </SettingsPanel>
    );
  }

  if (list.isError) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-r5-md border border-r5-danger/25 bg-r5-danger-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-r5-danger" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <p className="text-[14px] font-medium text-r5-danger">Couldn&apos;t load public shelf settings.</p>
            <p className="mt-0.5 text-[13px] text-r5-danger/90">
              {list.error instanceof Error
                ? list.error.message
                : "Check your connection, then try again."}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 sm:min-h-8"
          onClick={() => void list.refetch()}
        >
          <RefreshCw strokeWidth={1.75} aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const { showcase, books } = data;
  const link = showcase.username ? publicUrl(showcase.username) : null;
  const saving = saveProfile.isPending || busyBookId !== null;
  const canCollapse = books.length > COLLAPSED_BOOK_LIMIT;
  const visibleBooks =
    canCollapse && !showAllBooks ? books.slice(0, COLLAPSED_BOOK_LIMIT) : books;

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

      <SettingsRow
        layout="stack"
        label={<Label htmlFor="showcase-username">Shelf address</Label>}
        description="Lowercase letters, numbers, and underscores. This is the name in your public link."
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="showcase-username"
            value={usernameValue}
            onChange={(event) => setUsernameDraft(event.target.value.toLowerCase())}
            placeholder="your_name"
            autoComplete="off"
            spellCheck={false}
            inputSize="md"
            className="h-11 w-full sm:h-9 sm:flex-1"
          />
          <Button
            type="button"
            variant="outline"
            size="md"
            className="min-h-11 shrink-0 sm:min-h-9"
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
            {saveProfile.isPending ? (
              <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            ) : null}
            Save address
          </Button>
        </div>
        {link ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 truncate rounded-r5-md border border-r5-border bg-r5-muted/60 px-3 py-2 font-mono text-[12.5px] text-r5-fg">
              {link}
            </code>
            <Button
              type="button"
              variant="outline"
              size="md"
              className="min-h-11 sm:min-h-9"
              onClick={() => {
                void copyText(link).then((copied) =>
                  setStatus(
                    copied
                      ? { kind: "saved", message: "Link copied" }
                      : { kind: "error", message: "Couldn't copy. Select the link and copy it." },
                  ),
                );
              }}
            >
              <Copy className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Copy
            </Button>
            <Button type="button" variant="outline" size="md" className="min-h-11 sm:min-h-9" asChild>
              <a href={link} target="_blank" rel="noreferrer">
                <Globe className="size-4" strokeWidth={1.75} aria-hidden="true" />
                Open
              </a>
            </Button>
          </div>
        ) : (
          <p className="mt-3 text-[13px] text-r5-fg-muted">
            Choose an address to get a public link.
          </p>
        )}
      </SettingsRow>

      <SettingsRow
        layout="stack"
        label="Books on the public shelf"
        description={
          showcase.enabled
            ? "Tick a book to show its title, author and reading progress publicly."
            : "Turn the public shelf on to choose books."
        }
      >
        <div className="overflow-hidden rounded-r5-md border border-r5-border bg-r5-surface">
          {books.length === 0 ? (
            <p className="px-4 py-4 text-[13px] text-r5-fg-muted">
              Upload a book first, then choose it here.
            </p>
          ) : (
            <div className="divide-y divide-r5-border">
              {visibleBooks.map((book) => (
                <div
                  key={book.id}
                  className="flex min-h-12 items-center gap-3 px-4 py-2.5"
                >
                  <Checkbox
                    id={`showcase-book-${book.id}`}
                    checked={book.showcaseVisible}
                    disabled={busyBookId === book.id || !showcase.enabled}
                    onCheckedChange={(checked) => void toggleBook(book, checked === true)}
                  />
                  <Label
                    htmlFor={`showcase-book-${book.id}`}
                    className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-0.5 leading-tight"
                  >
                    <span className="block w-full truncate text-[14px] font-medium text-r5-fg">
                      {book.title}
                    </span>
                    <span className="block text-[12px] font-normal text-r5-fg-muted tabular-nums">
                      {book.author ?? "Unknown author"} · {Math.round(book.percentComplete)}%
                    </span>
                  </Label>
                  {busyBookId === book.id ? (
                    <Loader2
                      className="size-4 shrink-0 animate-spin text-r5-fg-muted"
                      strokeWidth={1.75}
                      aria-label="Saving"
                    />
                  ) : null}
                </div>
              ))}
            </div>
          )}

          <div
            role="status"
            aria-live="polite"
            className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-t border-r5-border bg-r5-muted/50 px-4 py-2 text-[13px]"
          >
            <div>
              {saving ? (
                <span className="text-r5-fg-muted">Saving…</span>
              ) : status?.kind === "saved" ? (
                <span className="text-r5-success">{status.message}</span>
              ) : status?.kind === "error" ? (
                <span className="text-r5-danger" role="alert">
                  {status.message}
                </span>
              ) : (
                <span className="text-r5-fg-muted">
                  Only books you tick here appear in public.
                </span>
              )}
            </div>
            {canCollapse ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11 sm:min-h-8"
                aria-expanded={showAllBooks}
                onClick={() => setShowAllBooks((prev) => !prev)}
              >
                {showAllBooks ? "Show fewer" : `Show all ${books.length} books`}
                <ChevronDown
                  className={cn(
                    "size-3.5 transition-transform duration-150 motion-reduce:transition-none",
                    showAllBooks && "rotate-180",
                  )}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </Button>
            ) : null}
          </div>
        </div>
      </SettingsRow>
    </SettingsPanel>
  );
}
