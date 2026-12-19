"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { THEME_STYLES } from "@/components/reader/epub-theme";
import type { EpubDisplaySettings } from "@/components/reader/epub-types";
import {
  READER_FONT_PRESETS,
  READER_SPACING_PRESETS,
  READER_THEME_PRESETS,
  closestPreset,
  readReaderDisplay,
  readerPreferences,
} from "@/lib/reader-preferences";
import {
  SegmentedControl,
  SettingsPanel,
  SettingsRow,
} from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";

const readingQueryKey = ["reading-settings"] as const;
const activitySettingsKey = ["activity-settings"] as const;

type ActivitySettings = {
  readingTimezone: string | null;
  shareReadingActivity: boolean;
  showcaseEnabled: boolean;
};

function timezoneChoices(): Array<string> {
  const detected = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const common = [
    "UTC",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "Europe/London",
    "Europe/Paris",
    "Asia/Kolkata",
    "Asia/Tokyo",
    "Australia/Sydney",
  ];
  return [...new Set([detected, ...common])];
}

type ReadingSettingsResponse = {
  settings: { preferences: unknown } | null;
};

type SaveState = "idle" | "pending" | "saved" | "error";

const themeLabel = (theme: EpubDisplaySettings["theme"]) =>
  READER_THEME_PRESETS.find((preset) => preset.value === theme)?.label ?? "Paper";
const fontLabel = (value: number) =>
  READER_FONT_PRESETS.find((preset) => preset.value === closestPreset(READER_FONT_PRESETS, value))
    ?.label ?? "Medium";
const spacingLabel = (value: number) =>
  READER_SPACING_PRESETS.find(
    (preset) => preset.value === closestPreset(READER_SPACING_PRESETS, value),
  )?.label ?? "Balanced";

export function ReadingPanel() {
  const queryClient = useQueryClient();
  const settingsQuery = useQuery({
    queryKey: readingQueryKey,
    queryFn: () => api<ReadingSettingsResponse>("/settings/reading"),
  });
  const activityQuery = useQuery({
    queryKey: activitySettingsKey,
    queryFn: () => api<ActivitySettings>("/activity/settings"),
  });
  const [draft, setDraft] = useState<EpubDisplaySettings | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [timezoneStatus, setTimezoneStatus] = useState<SaveState>("idle");
  const latestRef = useRef<EpubDisplaySettings | null>(null);
  const savingRef = useRef(false);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const saveTimezone = useMutation({
    mutationFn: (readingTimezone: string) =>
      api<ActivitySettings>("/activity/settings", {
        method: "PATCH",
        body: { readingTimezone },
      }),
    onMutate: () => setTimezoneStatus("pending"),
    onSuccess: () => {
      setTimezoneStatus("saved");
      void queryClient.invalidateQueries({ queryKey: activitySettingsKey });
      void queryClient.invalidateQueries({ queryKey: ["activity-summary"] });
      window.setTimeout(() => setTimezoneStatus("idle"), 2500);
    },
    onError: () => setTimezoneStatus("error"),
  });

  useEffect(
    () => () => {
      if (clearTimer.current) {
        clearTimeout(clearTimer.current);
      }
    },
    [],
  );

  const saved = settingsQuery.data
    ? readReaderDisplay(settingsQuery.data.settings?.preferences)
    : null;
  const value = draft ?? saved;

  async function persist(next: EpubDisplaySettings) {
    latestRef.current = next;
    setSaveState("pending");
    if (clearTimer.current) {
      clearTimeout(clearTimer.current);
      clearTimer.current = null;
    }
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    try {
      while (latestRef.current) {
        const payload = latestRef.current;
        latestRef.current = null;
        await api("/settings/reading", {
          method: "PUT",
          body: { preferences: readerPreferences(payload) },
        });
      }
      setSaveState("saved");
      void queryClient.invalidateQueries({ queryKey: readingQueryKey });
      clearTimer.current = setTimeout(() => setSaveState("idle"), 2500);
    } catch {
      setSaveState("error");
    } finally {
      savingRef.current = false;
    }
  }

  function update(patch: Partial<EpubDisplaySettings>) {
    if (!value) {
      return;
    }
    const next = { ...value, ...patch };
    setDraft(next);
    void persist(next);
  }

  if (settingsQuery.isPending) {
    return (
      <SettingsPanel>
        {[0, 1, 2].map((row) => (
          <div key={row} className="border-b px-5 py-4 last:border-b-0 sm:px-6">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-2 h-3.5 w-56" />
            <Skeleton className="mt-3 h-10 w-full max-w-sm" />
          </div>
        ))}
      </SettingsPanel>
    );
  }

  if (settingsQuery.isError) {
    return (
      <SettingsPanel>
        <div className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-start gap-3">
            <CircleAlert className="text-destructive mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[15px] font-medium">Couldn&apos;t load reading defaults</p>
              <p className="text-muted-foreground mt-0.5 text-[13.5px]">
                {settingsQuery.error instanceof Error
                  ? settingsQuery.error.message
                  : "Check your connection and try again."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0 px-4"
            onClick={() => void settingsQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      </SettingsPanel>
    );
  }

  if (!value) {
    return null;
  }

  const paper = THEME_STYLES[value.theme];
  const summary = `${themeLabel(value.theme)} · ${fontLabel(value.fontPct)} · ${spacingLabel(value.lineHeightPct)}`;

  const detectedZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const currentZone = activityQuery.data?.readingTimezone ?? detectedZone;

  return (
    <div>
      <SettingsPanel>
        <SettingsRow
          label="Reading timezone"
          description="Used for Home and public activity calendars. Changing it regroups past reading by local midnight."
        >
          <div className="grid gap-2">
            <label className="sr-only" htmlFor="reading-timezone">
              Reading timezone
            </label>
            <select
              id="reading-timezone"
              className="border-input bg-background h-11 w-full max-w-sm rounded-md border px-3 text-[15px]"
              value={currentZone}
              disabled={activityQuery.isPending || saveTimezone.isPending}
              onChange={(event) => saveTimezone.mutate(event.target.value)}
            >
              {timezoneChoices().map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replaceAll("_", " ")}
                  {zone === detectedZone ? " (detected)" : ""}
                </option>
              ))}
            </select>
            <p className="text-muted-foreground text-[12.5px]" role="status" aria-live="polite">
              {timezoneStatus === "pending"
                ? "Saving…"
                : timezoneStatus === "saved"
                  ? "Saved"
                  : timezoneStatus === "error"
                    ? "Couldn't save timezone."
                    : null}
            </p>
          </div>
        </SettingsRow>

        <SettingsRow
          label="Reader paper theme"
          description="The page surface inside the reading room."
        >
          <SegmentedControl
            label="Reader paper theme"
            value={value.theme}
            options={READER_THEME_PRESETS}
            onChange={(theme) => update({ theme })}
          />
        </SettingsRow>

        <SettingsRow
          label="Default font size"
          description="Base text scale for reflowable EPUB chapters."
        >
          <SegmentedControl
            label="Default font size"
            value={closestPreset(READER_FONT_PRESETS, value.fontPct)}
            options={READER_FONT_PRESETS}
            onChange={(fontPct) => update({ fontPct })}
          />
        </SettingsRow>

        <SettingsRow
          label="Line spacing"
          description="Vertical rhythm between lines of prose."
        >
          <SegmentedControl
            label="Line spacing"
            value={closestPreset(READER_SPACING_PRESETS, value.lineHeightPct)}
            options={READER_SPACING_PRESETS}
            onChange={(lineHeightPct) => update({ lineHeightPct })}
          />
        </SettingsRow>

        <div className="bg-secondary/40 px-5 py-5 sm:px-6">
          <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-muted-foreground text-[12.5px] font-semibold tracking-[0.06em] uppercase">
              Reflowable preview
            </span>
            <span className="text-muted-foreground text-[12.5px]">{summary}</span>
          </div>

          <div
            className="overflow-hidden rounded-md border"
            style={{
              backgroundColor: paper.bg,
              color: paper.fg,
              borderColor: "rgba(127, 127, 127, 0.28)",
            }}
          >
            <p
              className="font-serif px-5 py-5"
              style={{
                fontSize: `${(16 * value.fontPct) / 100}px`,
                lineHeight: 1.65 * (value.lineHeightPct / 100),
              }}
            >
              A room meant for sustained thought asks very little of the eye.{" "}
              <span
                className="rounded-[2px] px-0.5"
                style={{
                  backgroundColor: "rgba(240, 148, 79, 0.24)",
                  borderBottom: "1.5px solid #F0944F",
                }}
              >
                Every margin mark becomes an anchor for a future return
              </span>{" "}
              when you revisit a chapter weeks later.
            </p>
          </div>

          <p className="text-muted-foreground mt-2.5 text-[13px] leading-[1.5]">
            Applies to reflowable EPUB books. Fixed-page PDFs keep their original typography and
            use their own zoom controls.
          </p>
        </div>
      </SettingsPanel>

      <p
        role="status"
        aria-live="polite"
        className="text-muted-foreground mt-2 flex min-h-6 flex-wrap items-center gap-2 text-[13px]"
      >
        {saveState === "pending" ? (
          "Saving…"
        ) : saveState === "saved" ? (
          "Saved"
        ) : saveState === "error" ? (
          <>
            <span className="text-destructive" role="alert">
              Couldn&apos;t save your reading defaults.
            </span>
            <button
              type="button"
              className="text-foreground min-h-6 font-medium underline underline-offset-2"
              onClick={() => {
                if (draft) {
                  void persist(draft);
                }
              }}
            >
              Retry
            </button>
          </>
        ) : (
          "Used whenever a reflowable book opens."
        )}
      </p>
    </div>
  );
}
