"use client";

import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { EpubDisplaySettings, EpubFontFace } from "@/components/reader/epub-types";
import { pdfSpreadPages, turnPdfPage } from "@/components/reader/page-layout";
import type { PageLayout } from "@/components/reader/page-layout";
import type { PdfFit, PdfReadMode } from "@/components/reader/reader-contract";
import { READER_MARGIN_PRESETS, READER_THEME_PRESETS } from "@/lib/reader-preferences";
import { cn } from "@/lib/utils";

/** Small labelled grouping used by every control row in the panel. */
function ControlGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <p className="text-muted-foreground text-[12.5px] font-medium">{label}</p>
      {children}
    </div>
  );
}

/** Selected chip — brand ring so it stays obvious in light and dark reading themes. */
const selectedControlClass =
  "bg-background text-foreground shadow-sm ring-1 ring-[color:var(--brand-accent)]";

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; swatch?: string; disabled?: boolean }>;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="bg-muted grid auto-cols-fr grid-flow-col gap-1 rounded-md border border-border p-1"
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
              "focus-visible:ring-ring inline-flex min-h-9 items-center justify-center gap-1.5 rounded px-2 text-[13px] font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-45",
              selected ? selectedControlClass : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.swatch ? (
              <span
                aria-hidden="true"
                className="size-3 rounded-full border border-border"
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
    <div className="bg-secondary/60 flex items-center justify-between gap-2 rounded-md border p-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Decrease ${label}`}
        disabled={decreaseDisabled}
        onClick={onDecrease}
        className="size-8"
      >
        <Minus />
      </Button>
      <span className="min-w-14 text-center text-[13.5px] font-medium tabular-nums">
        {valueLabel}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Increase ${label}`}
        disabled={increaseDisabled}
        onClick={onIncrease}
        className="size-8"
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
  return (
    <div className="grid gap-4">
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
          options={READER_THEME_PRESETS}
          onChange={(theme) => onChange({ ...display, theme })}
        />
      </ControlGroup>

      <p className="text-muted-foreground border-t pt-3 text-[12px] leading-[1.5]">
        Scroll, Pages, and the one- or two-page view are in the reading bar below the book. New
        books inherit your account reading defaults; changes here apply only to this book.
      </p>
    </div>
  );
}

export function PdfDisplayControls({
  page,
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
  page: number;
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
  const navLayout = mode === "pages" && canSpread ? pageLayout : "single";
  const visible = pdfSpreadPages(page, pageCount, navLayout);

  return (
    <div className="grid gap-4">
      <ControlGroup label="Page navigation">
        <div className="flex w-full items-center justify-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Previous page"
            disabled={(visible[0] ?? 1) <= 1}
            onClick={() => onGoToPage(turnPdfPage(page, pageCount, navLayout, -1))}
            className="size-9 shrink-0"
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
              className="h-9 w-16 shrink-0 text-center text-[13.5px] tabular-nums"
              onBlur={(event) => onGoToPage(Number(event.currentTarget.value))}
            />
            <span className="text-muted-foreground shrink-0 text-[13px] tabular-nums">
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
            className="size-9 shrink-0"
          >
            <ChevronRight />
          </Button>
        </div>
      </ControlGroup>

      <ControlGroup label="Zoom">
        <Stepper
          label="zoom"
          valueLabel={`${Math.round(zoom * 100)}%`}
          decreaseDisabled={zoom <= 0.5}
          increaseDisabled={zoom >= 3}
          onDecrease={() => onZoomChange(Math.round((zoom - 0.1) * 10) / 10)}
          onIncrease={() => onZoomChange(Math.round((zoom + 0.1) * 10) / 10)}
        />
        <div className="mt-1.5 grid grid-cols-2 gap-1.5">
          <Button
            type="button"
            variant="outline"
            aria-pressed={fit === "width"}
            className={cn("min-h-9 text-[13px]", fit === "width" && selectedControlClass)}
            onClick={() => onFitChange("width")}
          >
            Fit width
          </Button>
          <Button
            type="button"
            variant="outline"
            aria-pressed={fit === "page"}
            className={cn("min-h-9 text-[13px]", fit === "page" && selectedControlClass)}
            onClick={() => onFitChange("page")}
          >
            Fit page
          </Button>
        </div>
      </ControlGroup>

      <label className="flex items-start justify-between gap-3 text-[13.5px]">
        <span className="font-medium">Dark reading room</span>
        <input
          type="checkbox"
          checked={darkRender}
          onChange={(event) => onDarkRenderChange(event.target.checked)}
          className="accent-brand-accent mt-0.5 size-4 shrink-0"
        />
      </label>
      <p className="text-muted-foreground -mt-2 text-[12px] leading-[1.5]">
        Darkens the reader and surrounding background while keeping original PDF colors and images
        intact.
      </p>

      <p className="text-muted-foreground border-t pt-3 text-[12px] leading-[1.5]">
        PDF pages are fixed. Zoom and fit change the view only, not the document. Scroll, Pages, and
        the one- or two-page view are in the reading bar below the book.
      </p>
    </div>
  );
}
