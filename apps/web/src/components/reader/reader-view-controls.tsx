"use client";

import { Maximize, Minimize, ZoomIn } from "lucide-react";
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
  zoom,
}: {
  mode: "scroll" | "pages";
  onModeChange: (mode: "scroll" | "pages") => void;
  pageLayout: PageLayout;
  onPageLayoutChange: (layout: PageLayout) => void;
  canSpread: boolean;
  fullscreen: boolean;
  fullscreenBusy: boolean;
  onFullscreen: () => void;
  /** PDF only: the shown zoom, and how to change it. */
  zoom?: { percent: number; onOpen: () => void };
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
            aria-label="1 page"
            aria-pressed={!canSpread || pageLayout === "single"}
            onClick={() => onPageLayoutChange("single")}
          >
            <span className="reader-view-long">1 page</span>
            <span className="reader-view-short" aria-hidden="true">
              1
            </span>
          </button>
          <button
            type="button"
            aria-label="2 pages"
            aria-pressed={canSpread && pageLayout === "double"}
            disabled={!canSpread}
            title={!canSpread ? "Widen the reading area to show two pages" : undefined}
            onClick={() => onPageLayoutChange("double")}
          >
            <span className="reader-view-long">2 pages</span>
            <span className="reader-view-short" aria-hidden="true">
              2
            </span>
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
      {zoom ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="reader-zoom-button font-mono tabular-nums"
          aria-label={`Zoom ${zoom.percent}%. Change zoom and fit`}
          onClick={zoom.onOpen}
        >
          <ZoomIn />
          {zoom.percent}%
        </Button>
      ) : null}
    </div>
  );
}
