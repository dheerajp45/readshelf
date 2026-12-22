"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
        <div className="grid gap-3 px-5 py-5 sm:px-6">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-11 w-full max-w-sm" />
        </div>
      </SettingsPanel>
    );
  }

  if (settings.isError) {
    return (
      <SettingsPanel>
        <div className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-[15px] font-medium">Couldn&apos;t load your timezone</p>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0 px-4"
            onClick={() => void settings.refetch()}
          >
            Retry
          </Button>
        </div>
      </SettingsPanel>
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
        <div className="grid w-full gap-2 sm:max-w-sm">
          <label className="sr-only" htmlFor="reading-timezone">
            Reading timezone
          </label>
          <select
            id="reading-timezone"
            className="border-input bg-background h-11 w-full rounded-md border px-3 text-[15px]"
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
          <div className="text-muted-foreground flex min-h-6 flex-wrap items-center gap-2 text-[12.5px]">
            <p role="status" aria-live="polite">
              {status === "pending"
                ? "Saving…"
                : status === "saved"
                  ? "Saved"
                  : status === "error"
                    ? "Couldn't save timezone. Your choice is kept."
                    : savedZone
                      ? null
                      : "No timezone saved yet. Days use UTC until you choose one."}
            </p>
            {status === "error" && draft ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11"
                onClick={() => saveTimezone.mutate(draft)}
              >
                Retry
              </Button>
            ) : null}
          </div>
        </div>
      </SettingsRow>
      <SettingsRow
        label="Private analytics"
        description="Completed-book and saved-progress analytics are private to your account."
      >
        <Link
          href="/analytics"
          className="focus-visible:ring-ring inline-flex min-h-11 items-center text-[15px] underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none"
        >
          View analytics
        </Link>
      </SettingsRow>
    </SettingsPanel>
  );
}
