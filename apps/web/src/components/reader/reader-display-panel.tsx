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
      <p className="text-muted-foreground text-[12.5px] font-semibold">{label}</p>
      {children}
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; swatch?: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="bg-secondary/60 grid auto-cols-fr grid-flow-col gap-1 rounded-md border p-1"
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "focus-visible:ring-ring inline-flex min-h-9 items-center justify-center gap-1.5 rounded px-2 text-[13px] font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
              selected
                ? "bg-card text-foreground shadow-sm ring-1 ring-black/5 dark:ring-white/10"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.swatch ? (
              <span
                aria-hidden="true"
                className="size-3 rounded-full border border-black/20 dark:border-white/25"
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
      <span className="min-w-14 text-center text-[13.5px] font-semibold tabular-nums">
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
  canSpread,
}: {
  display: EpubDisplaySettings;
  onChange: (next: EpubDisplaySettings) => void;
  canSpread: boolean;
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

      <ControlGroup label="Layout">
        <Segmented
          label="EPUB layout"
          value={display.layout}
          options={[
            { value: "scroll", label: "Scroll" },
            { value: "pages", label: "Pages" },
          ]}
          onChange={(layout) => onChange({ ...display, layout })}
        />
      </ControlGroup>

      {display.layout === "pages" ? (
        <ControlGroup label="Pages per view">
          <Segmented
            label="Pages per view"
            value={!canSpread ? "single" : display.pageLayout}
            options={[
              { value: "single", label: "1 page" },
              { value: "double", label: "2 pages" },
            ]}
            onChange={(pageLayout) => {
              if (pageLayout === "double" && !canSpread) {
                return;
              }
              onChange({ ...display, pageLayout: pageLayout as PageLayout });
            }}
          />
          {!canSpread ? (
            <p className="text-muted-foreground text-[12px] leading-[1.45]">
              Widen the reading area to show two pages.
            </p>
          ) : null}
        </ControlGroup>
      ) : null}

      <p className="text-muted-foreground border-t pt-3 text-[12px] leading-[1.5]">
        New books inherit your account reading defaults. Changes here apply only to this book.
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
  onModeChange,
  pageLayout,
  onPageLayoutChange,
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
  onModeChange: (mode: PdfReadMode) => void;
  pageLayout: PageLayout;
  onPageLayoutChange: (layout: PageLayout) => void;
  canSpread: boolean;
  darkRender: boolean;
  onDarkRenderChange: (on: boolean) => void;
}) {
  const navLayout = mode === "pages" && canSpread ? pageLayout : "single";
  const lastVisible = pdfSpreadPages(page, pageCount, navLayout).at(-1) ?? page;

  return (
    <div className="grid gap-4">
      <ControlGroup label="Page navigation">
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => onGoToPage(turnPdfPage(page, pageCount, navLayout, -1))}
            className="size-9"
          >
            <ChevronLeft />
          </Button>
          <form
            className="flex flex-1 items-center gap-1"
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
              className="h-9 w-16 text-center text-[13.5px] tabular-nums"
              onBlur={(event) => onGoToPage(Number(event.currentTarget.value))}
            />
            <span className="text-muted-foreground text-[13px] tabular-nums">
              of {pageCount || "…"}
            </span>
          </form>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Next page"
            disabled={!pageCount || lastVisible >= pageCount}
            onClick={() => onGoToPage(turnPdfPage(page, pageCount, navLayout, 1))}
            className="size-9"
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
            variant={fit === "width" ? "secondary" : "outline"}
            aria-pressed={fit === "width"}
            className="min-h-9 text-[13px]"
            onClick={() => onFitChange("width")}
          >
            Fit width
          </Button>
          <Button
            type="button"
            variant={fit === "page" ? "secondary" : "outline"}
            aria-pressed={fit === "page"}
            className="min-h-9 text-[13px]"
            onClick={() => onFitChange("page")}
          >
            Fit page
          </Button>
        </div>
      </ControlGroup>

      <ControlGroup label="Layout">
        <Segmented
          label="PDF layout"
          value={mode}
          options={[
            { value: "scroll", label: "Scroll" },
            { value: "pages", label: "Pages" },
          ]}
          onChange={onModeChange}
        />
      </ControlGroup>

      {mode === "pages" ? (
        <ControlGroup label="Pages per view">
          <Segmented
            label="Pages per view"
            value={!canSpread ? "single" : pageLayout}
            options={[
              { value: "single", label: "1 page" },
              { value: "double", label: "2 pages" },
            ]}
            onChange={(next) => {
              if (next === "double" && !canSpread) {
                return;
              }
              onPageLayoutChange(next as PageLayout);
            }}
          />
          {!canSpread ? (
            <p className="text-muted-foreground text-[12px] leading-[1.45]">
              Widen the reading area to show two pages.
            </p>
          ) : null}
        </ControlGroup>
      ) : null}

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
        PDF pages are fixed. Zoom and fit change the view only, not the document.
      </p>
    </div>
  );
}
