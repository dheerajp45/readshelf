"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, RefreshCw } from "lucide-react";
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
  const [draft, setDraft] = useState<EpubDisplaySettings | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const latestRef = useRef<EpubDisplaySettings | null>(null);
  const savingRef = useRef(false);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
          <div key={row} className="border-b border-r5-border px-4 py-4 last:border-b-0 sm:px-5 lg:px-0">
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="mt-2 h-3 w-56" />
            <Skeleton className="mt-3 h-9 w-full max-w-sm" />
          </div>
        ))}
      </SettingsPanel>
    );
  }

  if (settingsQuery.isError) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-r5-md border border-r5-danger/25 bg-r5-danger-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-r5-danger" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <p className="text-[14px] font-medium text-r5-danger">Couldn&apos;t load reading defaults.</p>
            <p className="mt-0.5 text-[13px] text-r5-danger/90">
              {settingsQuery.error instanceof Error
                ? settingsQuery.error.message
                : "Check your connection, then try again."}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 sm:min-h-8"
          onClick={() => void settingsQuery.refetch()}
        >
          <RefreshCw strokeWidth={1.75} aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  if (!value) {
    return null;
  }

  const paper = THEME_STYLES[value.theme];
  const summary = `${themeLabel(value.theme)} · ${fontLabel(value.fontPct)} · ${spacingLabel(value.lineHeightPct)}`;

  return (
    <div>
      <SettingsPanel>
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
      </SettingsPanel>

      <div className="mt-5 rounded-r5-lg border border-r5-border bg-r5-muted/50 p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-[13px] font-medium text-r5-fg-muted">
            Reflowable preview
          </span>
          <span className="font-mono text-[12px] text-r5-fg-muted">{summary}</span>
        </div>

        <div
          className="overflow-hidden rounded-r5-md border border-r5-border"
          style={{
            backgroundColor: paper.bg,
            color: paper.fg,
          }}
        >
          <p
            className="px-5 py-5 font-serif"
            style={{
              fontSize: `${(16 * value.fontPct) / 100}px`,
              lineHeight: 1.65 * (value.lineHeightPct / 100),
            }}
          >
            A room meant for sustained thought asks very little of the eye.{" "}
            <span
              className="rounded-[2px] px-0.5"
              style={{
                backgroundColor: "var(--color-r5-hl-yellow)",
              }}
            >
              Every margin mark becomes an anchor for a future return
            </span>{" "}
            when you revisit a chapter weeks later.
          </p>
        </div>

        <p className="mt-3 text-[13px] leading-[1.5] text-r5-fg-muted">
          Applies to reflowable EPUB books. Fixed-page PDFs keep their original typography and use
          their own zoom controls.
        </p>
      </div>

      <p
        role="status"
        aria-live="polite"
        className="mt-2.5 flex min-h-6 flex-wrap items-center gap-2 text-[13px] text-r5-fg-muted"
      >
        {saveState === "pending" ? (
          "Saving…"
        ) : saveState === "saved" ? (
          <span className="text-r5-success">Saved</span>
        ) : saveState === "error" ? (
          <>
            <span className="text-r5-danger" role="alert">
              Couldn&apos;t save your reading defaults.
            </span>
            <button
              type="button"
              className="min-h-11 px-1 font-medium sm:min-h-6 text-r5-accent underline underline-offset-2 focus-visible:rounded-r5-sm focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
              onClick={() => {
                if (draft) {
                  void persist(draft);
                }
              }}
            >
              Try again
            </button>
          </>
        ) : (
          "Used whenever a reflowable book opens."
        )}
      </p>
    </div>
  );
}
