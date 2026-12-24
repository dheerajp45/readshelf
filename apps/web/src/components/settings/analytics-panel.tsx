"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ChevronsUpDown, CircleAlert, RefreshCw } from "lucide-react";
import { SettingsPanel, SettingsRow } from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import {
  activitySettingsKey,
  invalidateActivityAfterTimezoneChange,
} from "@/lib/activity-queries";
import type { ActivitySettings } from "@/lib/activity-queries";
import { timezoneOptions } from "@/lib/timezone-options";

type SaveState = "idle" | "pending" | "saved" | "error";

export function AnalyticsPanel() {
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: activitySettingsKey,
    queryFn: () => api<ActivitySettings>("/activity/settings"),
  });
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState<SaveState>("idle");
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current) {
        clearTimeout(resetTimer.current);
      }
    },
    [],
  );

  const saveTimezone = useMutation({
    mutationFn: (readingTimezone: string) =>
      api<ActivitySettings>("/activity/settings", {
        method: "PATCH",
        body: { readingTimezone },
      }),
    onMutate: () => {
      if (resetTimer.current) {
        clearTimeout(resetTimer.current);
      }
      setStatus("pending");
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(activitySettingsKey, saved);
      setDraft(null);
      setStatus("saved");
      invalidateActivityAfterTimezoneChange(queryClient);
      resetTimer.current = setTimeout(() => setStatus("idle"), 2500);
    },
    onError: () => setStatus("error"),
  });

  if (settings.isPending) {
    return (
      <SettingsPanel>
        <div className="grid gap-3 px-4 py-4 sm:px-5 lg:px-0">
          <Skeleton className="h-3.5 w-36" />
          <Skeleton className="h-9 w-full max-w-sm" />
        </div>
      </SettingsPanel>
    );
  }

  if (settings.isError) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-r5-md border border-r5-danger/25 bg-r5-danger-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-r5-danger" strokeWidth={1.75} aria-hidden="true" />
          <p className="text-[14px] font-medium text-r5-danger">Couldn&apos;t load your timezone.</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 sm:min-h-8"
          onClick={() => void settings.refetch()}
        >
          <RefreshCw strokeWidth={1.75} aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  const detectedZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const savedZone = settings.data?.readingTimezone ?? null;
  const currentZone = draft ?? savedZone ?? "UTC";
  const options = timezoneOptions({ detected: detectedZone, saved: savedZone, chosen: draft });

  return (
    <SettingsPanel>
      <SettingsRow
        label="Reading timezone"
        description="Changing it regroups past reading by local midnight."
      >
        <div className="grid w-full gap-2 sm:max-w-[280px]">
          <label className="sr-only" htmlFor="reading-timezone">
            Reading timezone
          </label>
          <div className="relative">
            <select
              id="reading-timezone"
              className="h-11 w-full appearance-none rounded-r5-md border border-r5-border-strong bg-r5-surface pr-9 pl-3 text-[14px] font-medium text-r5-fg shadow-r5-control transition-colors duration-150 focus-visible:border-r5-accent focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-r5-muted disabled:text-r5-fg-muted sm:h-9"
              value={currentZone}
              disabled={saveTimezone.isPending}
              onChange={(event) => {
                const next = event.target.value;
                setDraft(next);
                saveTimezone.mutate(next);
              }}
            >
              {options.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replaceAll("_", " ")}
                  {zone === detectedZone ? " (detected)" : ""}
                </option>
              ))}
            </select>
            <ChevronsUpDown
              className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-r5-fg-muted"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
          {status !== "idle" || !savedZone ? (
            <div className="flex min-h-6 flex-wrap items-center gap-2 text-[12px] text-r5-fg-muted">
              <p role="status" aria-live="polite">
                {status === "pending" ? (
                  "Saving…"
                ) : status === "saved" ? (
                  <span className="text-r5-success">Saved</span>
                ) : status === "error" ? (
                  <span className="text-r5-danger">Couldn&apos;t save timezone. Your choice is kept.</span>
                ) : (
                  "No timezone saved yet. Days use UTC until you choose one."
                )}
              </p>
              {status === "error" && draft ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11 sm:min-h-8"
                  onClick={() => saveTimezone.mutate(draft)}
                >
                  <RefreshCw strokeWidth={1.75} aria-hidden="true" />
                  Try again
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </SettingsRow>
      <SettingsRow
        label="Private analytics"
        description="Completed-book and saved-progress analytics are private to your account."
      >
        <Link
          href="/analytics"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-r5-sm text-[14px] font-medium text-r5-accent transition-colors duration-150 hover:text-r5-accent-hover focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-9 sm:justify-end"
        >
          View analytics
          <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </SettingsRow>
    </SettingsPanel>
  );
}
