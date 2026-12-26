"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import type { EpubDisplaySettings, EpubFontFace } from "@/components/reader/epub-types";
import { pdfSpreadPages, turnPdfPage } from "@/components/reader/page-layout";
import type { PageLayout } from "@/components/reader/page-layout";
import { PDF_ZOOM_MAX, PDF_ZOOM_MIN } from "@/components/reader/reader-contract";
import type { PdfFit, PdfReadMode } from "@/components/reader/reader-contract";
import { pageOf } from "@/components/reader/reader-place";
import { useReaderPlace } from "@/components/reader/reader-place-store";
import type { ReaderPlaceStore } from "@/components/reader/reader-place-store";
import { READER_MARGIN_PRESETS, READER_THEME_PRESETS } from "@/lib/reader-preferences";
import { SELECTED_CONTROL } from "@/lib/selected-control";
import { cn } from "@/lib/utils";

/** Small labelled grouping used by every control row in the panel. */
function ControlGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <p className="text-r5-fg-muted text-[13px] font-medium">{label}</p>
      {children}
    </div>
  );
}

const R5_THEME_SWATCH: Record<EpubDisplaySettings["theme"], string> = {
  light: "#ffffff",
  sepia: "#f5ecd9",
  dark: "#16161a",
};

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; swatch?: string; disabled?: boolean }>;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        "bg-r5-muted grid auto-cols-fr grid-flow-col gap-0.5 rounded-[9px] p-[3px]",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex min-h-8 max-md:min-h-11 items-center justify-center gap-1.5 rounded-r5-sm px-2 text-[13px] font-medium transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45",
              selected ? SELECTED_CONTROL : "text-r5-fg-muted hover:text-r5-fg",
            )}
          >
            {option.swatch ? (
              <span
                aria-hidden="true"
                className="border-r5-border-strong size-3 rounded-full border"
                style={{ backgroundColor: option.swatch }}
              />
            ) : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function Stepper({
  label,
  valueLabel,
  onDecrease,
  onIncrease,
  decreaseDisabled,
  increaseDisabled,
}: {
  label: string;
  valueLabel: string;
  onDecrease: () => void;
  onIncrease: () => void;
  decreaseDisabled?: boolean;
  increaseDisabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Decrease ${label}`}
        disabled={decreaseDisabled}
        onClick={onDecrease}
        className="size-8 shrink-0 max-md:size-11"
      >
        <Minus />
      </Button>
      <span className="min-w-12 text-center font-mono text-[13px] font-medium text-r5-fg tabular-nums">
        {valueLabel}
      </span>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Increase ${label}`}
        disabled={increaseDisabled}
        onClick={onIncrease}
        className="size-8 shrink-0 max-md:size-11"
      >
        <Plus />
      </Button>
    </div>
  );
}

const FONT_OPTIONS: ReadonlyArray<{ value: EpubFontFace; label: string }> = [
  { value: "publisher", label: "Publisher" },
  { value: "serif", label: "Literata" },
  { value: "sans", label: "Sans" },
];

const FONT_MIN = 80;
const FONT_MAX = 160;
const FONT_STEP = 10;
const LINE_MIN = 80;
const LINE_MAX = 160;

export function EpubDisplayControls({
  display,
  onChange,
}: {
  display: EpubDisplaySettings;
  onChange: (next: EpubDisplaySettings) => void;
}) {
  const themeOptions = READER_THEME_PRESETS.map((preset) => ({
    ...preset,
    swatch: R5_THEME_SWATCH[preset.value],
  }));

  return (
    <div className="grid gap-[18px]">
      <ControlGroup label="Font">
        <Segmented
          label="Book font"
          value={display.fontFace}
          options={FONT_OPTIONS}
          onChange={(fontFace) => onChange({ ...display, fontFace })}
        />
      </ControlGroup>

      <ControlGroup label="Font size">
        <Stepper
          label="font size"
          valueLabel={`${display.fontPct}%`}
          decreaseDisabled={display.fontPct <= FONT_MIN}
          increaseDisabled={display.fontPct >= FONT_MAX}
          onDecrease={() =>
            onChange({ ...display, fontPct: Math.max(FONT_MIN, display.fontPct - FONT_STEP) })
          }
          onIncrease={() =>
            onChange({ ...display, fontPct: Math.min(FONT_MAX, display.fontPct + FONT_STEP) })
          }
        />
      </ControlGroup>

      <ControlGroup label="Line spacing">
        <Segmented
          label="Line spacing"
          value={String(display.lineHeightPct)}
          options={[
            { value: "90", label: "Compact" },
            { value: "100", label: "Balanced" },
            { value: "120", label: "Relaxed" },
          ]}
          onChange={(lineHeightPct) =>
            onChange({
              ...display,
              lineHeightPct: Math.min(LINE_MAX, Math.max(LINE_MIN, Number(lineHeightPct))),
            })
          }
        />
      </ControlGroup>

      <ControlGroup label="Margins">
        <Segmented
          label="Reading margins"
          value={display.margin}
          options={READER_MARGIN_PRESETS}
          onChange={(margin) => onChange({ ...display, margin })}
        />
      </ControlGroup>

      <ControlGroup label="Book paper theme">
        <Segmented
          label="Book paper theme"
          value={display.theme}
          options={themeOptions}
          onChange={(theme) => onChange({ ...display, theme })}
        />
      </ControlGroup>

      <div className="border-r5-border text-r5-fg-muted grid gap-1.5 border-t pt-3 text-[12px] leading-[1.5]">
        <p>
          Scroll, Pages, and the one- or two-page view are in the reading bar below the book. New
          books inherit your account reading defaults; changes here apply only to this book.
        </p>
        {/* Keyboard tips mean nothing on a touch screen. */}
        <p className="reader-key-tips font-mono text-[11.5px]">← → or PageUp PageDown: turn pages</p>
        <p className="reader-key-tips font-mono text-[11.5px]">F: fullscreen · Esc: exit</p>
      </div>
    </div>
  );
}

export function PdfDisplayControls({
  place,
  pageCount,
  onGoToPage,
  zoom,
  onZoomChange,
  fit,
  onFitChange,
  mode,
  pageLayout,
  canSpread,
  darkRender,
  onDarkRenderChange,
}: {
  place: ReaderPlaceStore;
  pageCount: number;
  onGoToPage: (page: number) => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  fit: PdfFit;
  onFitChange: (fit: PdfFit) => void;
  mode: PdfReadMode;
  pageLayout: PageLayout;
  canSpread: boolean;
  darkRender: boolean;
  onDarkRenderChange: (on: boolean) => void;
}) {
  const page = pageOf(useReaderPlace(place).position);
  const navLayout = mode === "pages" && canSpread ? pageLayout : "single";
  const visible = pdfSpreadPages(page, pageCount, navLayout);

  return (
    <div className="grid gap-[18px]">
      <ControlGroup label="Zoom">
        <Stepper
          label="zoom"
          valueLabel={`${Math.round(zoom * 100)}%`}
          decreaseDisabled={zoom <= PDF_ZOOM_MIN}
          increaseDisabled={zoom >= PDF_ZOOM_MAX}
          onDecrease={() => onZoomChange(Math.round((zoom - 0.1) * 10) / 10)}
          onIncrease={() => onZoomChange(Math.round((zoom + 0.1) * 10) / 10)}
        />
        <Segmented
          label="Page fit"
          value={fit}
          options={[
            { value: "width", label: "Fit width" },
            { value: "page", label: "Fit page" },
          ]}
          onChange={onFitChange}
          className="mt-1.5"
        />
      </ControlGroup>

      <ControlGroup label="Page navigation">
        <div className="flex w-full items-center justify-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Previous page"
            disabled={(visible[0] ?? 1) <= 1}
            onClick={() => onGoToPage(turnPdfPage(page, pageCount, navLayout, -1))}
            className="size-8 shrink-0 max-md:size-11"
          >
            <ChevronLeft />
          </Button>
          <form
            className="flex items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              const input = event.currentTarget.elements.namedItem("page") as HTMLInputElement;
              onGoToPage(Number(input.value));
            }}
          >
            <label className="sr-only" htmlFor="pdf-display-page">
              Go to page
            </label>
            <Input
              id="pdf-display-page"
              name="page"
              key={page}
              type="text"
              inputMode="numeric"
              defaultValue={page}
              disabled={!pageCount}
              className="h-8 w-16 max-md:h-11 shrink-0 text-center font-mono text-[13px] tabular-nums"
              onBlur={(event) => onGoToPage(Number(event.currentTarget.value))}
            />
            <span className="text-r5-fg-muted shrink-0 font-mono text-[12px] tabular-nums">
              of {pageCount || "…"}
            </span>
          </form>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Next page"
            disabled={!pageCount || (visible.at(-1) ?? page) >= pageCount}
            onClick={() => onGoToPage(turnPdfPage(page, pageCount, navLayout, 1))}
            className="size-8 shrink-0 max-md:size-11"
          >
            <ChevronRight />
          </Button>
        </div>
      </ControlGroup>

      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-[13.5px]">
        <span className="text-r5-fg font-medium">Dark reading room</span>
        <Checkbox
          checked={darkRender}
          onCheckedChange={(checked) => onDarkRenderChange(checked === true)}
        />
      </label>
      <p className="text-r5-fg-muted -mt-2.5 text-[12px] leading-[1.5]">
        Darkens the reader and surrounding background while keeping original PDF colors and images
        intact.
      </p>

      <div className="border-r5-border text-r5-fg-muted grid gap-1.5 border-t pt-3 text-[12px] leading-[1.5]">
        <p>
          PDF pages are fixed, so text can&apos;t reflow to fit a phone. Pinch or use Zoom to make
          it bigger; Fit width usually reads best. Scroll, Pages, and the one- or two-page view are
          in the reading bar below the book.
        </p>
        {/* Keyboard tips mean nothing on a touch screen. */}
        <p className="reader-key-tips font-mono text-[11.5px]">← → or PageUp PageDown: turn pages</p>
        <p className="reader-key-tips font-mono text-[11.5px]">F: fullscreen · Esc: exit</p>
      </div>
    </div>
  );
}
