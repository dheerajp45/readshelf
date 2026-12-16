"use client";

import { Maximize, Minimize } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PageLayout } from "./page-layout";

export function ReaderViewControls({
  mode,
  onModeChange,
  pageLayout,
  onPageLayoutChange,
  canSpread,
  fullscreen,
  fullscreenBusy,
  onFullscreen,
}: {
  mode: "scroll" | "pages";
  onModeChange: (mode: "scroll" | "pages") => void;
  pageLayout: PageLayout;
  onPageLayoutChange: (layout: PageLayout) => void;
  canSpread: boolean;
  fullscreen: boolean;
  fullscreenBusy: boolean;
  onFullscreen: () => void;
}) {
  return (
    <div className="reader-view-controls">
      <div className="reader-view-options" role="group" aria-label="Reading layout">
        {(["scroll", "pages"] as const).map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={mode === value}
            onClick={() => onModeChange(value)}
          >
            {value === "scroll" ? "Scroll" : "Pages"}
          </button>
        ))}
      </div>
      {mode === "pages" ? (
        <div className="reader-view-options" role="group" aria-label="Pages per view">
          <button
            type="button"
            aria-pressed={!canSpread || pageLayout === "single"}
            onClick={() => onPageLayoutChange("single")}
          >
            1 page
          </button>
          <button
            type="button"
            aria-pressed={canSpread && pageLayout === "double"}
            disabled={!canSpread}
            title={!canSpread ? "Widen the reading area to show two pages" : undefined}
            onClick={() => onPageLayoutChange("double")}
          >
            2 pages
          </button>
        </div>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="reader-fullscreen-button"
        aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
        aria-keyshortcuts="f"
        title={fullscreen ? "Exit fullscreen (Esc)" : "Fullscreen (F)"}
        disabled={fullscreenBusy}
        onClick={onFullscreen}
      >
        {fullscreen ? <Minimize /> : <Maximize />}
        <span>{fullscreen ? "Exit fullscreen" : "Fullscreen"}</span>
      </Button>
    </div>
  );
}
