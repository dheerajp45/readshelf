import type {
  EpubAlign,
  EpubBookTheme,
  EpubDisplaySettings,
  EpubFontFace,
  EpubMargin,
  EpubReadMode,
} from "@/components/reader/epub-types";
import type { PdfFit, PdfReadMode } from "@/components/reader/reader-contract";
import type { PageLayout } from "@/components/reader/page-layout";

export type PdfDisplaySettings = {
  mode: PdfReadMode;
  fit: PdfFit;
  zoom: number;
  darkRender: boolean;
  pageLayout: PageLayout;
};

export function readPdfDisplay(preferences: unknown): PdfDisplaySettings {
  const pdf =
    preferences && typeof preferences === "object" && "pdf" in preferences ? preferences.pdf : null;
  const value = pdf && typeof pdf === "object" ? (pdf as Record<string, unknown>) : {};
  return {
    mode: oneOf(value.mode, ["scroll", "pages"], "scroll"),
    fit: oneOf(value.fit, ["custom", "width", "page"], "width"),
    zoom:
      typeof value.zoom === "number" && Number.isFinite(value.zoom)
        ? Math.max(0.5, Math.min(3, value.zoom))
        : 1.15,
    darkRender: value.darkRender === true,
    pageLayout: oneOf(value.pageLayout, ["single", "double"], "single"),
  };
}

/**
 * Global EPUB reading defaults and per-book overrides share `ReadingSettings.preferences`
 * (D026). Values are stored as percentages so the reader's existing display options can use
 * them without translation. `margin` and `layout` were added with the reader redesign; older
 * saved rows simply fall back to the defaults.
 */
export const READER_FONT_PRESETS = [
  { value: 90, label: "Small" },
  { value: 100, label: "Medium" },
  { value: 115, label: "Large" },
  { value: 130, label: "Extra large" },
] as const;

export const READER_SPACING_PRESETS = [
  { value: 90, label: "Compact" },
  { value: 100, label: "Balanced" },
  { value: 120, label: "Relaxed" },
] as const;

export const READER_THEME_PRESETS: ReadonlyArray<{
  value: EpubBookTheme;
  label: string;
  swatch: string;
}> = [
  { value: "light", label: "Paper", swatch: "#fdfdfb" },
  { value: "sepia", label: "Sepia", swatch: "#f6efe2" },
  { value: "dark", label: "Night", swatch: "#141518" },
];

export const READER_MARGIN_PRESETS: ReadonlyArray<{ value: EpubMargin; label: string }> = [
  { value: "narrow", label: "Narrow" },
  { value: "medium", label: "Medium" },
  { value: "wide", label: "Wide" },
];

/** Book font choices in the Display panel, in the order shown. Plain labels; D128 names the last two. */
export const READER_FONT_FACE_PRESETS: ReadonlyArray<{ value: EpubFontFace; label: string }> = [
  { value: "publisher", label: "Publisher" },
  { value: "serif", label: "Literata" },
  { value: "sans", label: "Sans" },
  { value: "atkinson", label: "Easy read" },
  { value: "opendyslexic", label: "Dyslexia friendly" },
];

export const DEFAULT_READER_DISPLAY: EpubDisplaySettings = {
  theme: "light",
  fontFace: "serif",
  fontPct: 100,
  lineHeightPct: 100,
  letterSpacing: 0,
  align: "left",
  margin: "medium",
  layout: "scroll",
  pageLayout: "single",
};

const THEMES: ReadonlyArray<EpubBookTheme> = ["light", "sepia", "dark"];
const FACES: ReadonlyArray<EpubFontFace> = ["serif", "sans", "publisher", "atkinson", "opendyslexic"];
const ALIGNS: ReadonlyArray<EpubAlign> = ["left", "justify"];
const MARGINS: ReadonlyArray<EpubMargin> = ["narrow", "medium", "wide"];
const LAYOUTS: ReadonlyArray<EpubReadMode> = ["scroll", "pages"];

function bounded(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(value)));
}

function oneOf<T extends string>(value: unknown, allowed: ReadonlyArray<T>, fallback: T): T {
  return typeof value === "string" && (allowed as ReadonlyArray<string>).includes(value)
    ? (value as T)
    : fallback;
}

/** Reads the JSON stored by `PUT /settings/reading` (or a per-book override) safely. */
export function readReaderDisplay(preferences: unknown): EpubDisplaySettings {
  const epub =
    preferences && typeof preferences === "object" && "epub" in preferences
      ? (preferences as { epub?: unknown }).epub
      : undefined;
  const value = epub && typeof epub === "object" ? (epub as Record<string, unknown>) : {};

  return {
    theme: oneOf(value.theme, THEMES, DEFAULT_READER_DISPLAY.theme),
    fontFace: oneOf(value.fontFace, FACES, DEFAULT_READER_DISPLAY.fontFace),
    fontPct: bounded(value.fontPct, DEFAULT_READER_DISPLAY.fontPct, 80, 160),
    lineHeightPct: bounded(value.lineHeightPct, DEFAULT_READER_DISPLAY.lineHeightPct, 80, 160),
    letterSpacing: bounded(value.letterSpacing, DEFAULT_READER_DISPLAY.letterSpacing, 0, 4),
    align: oneOf(value.align, ALIGNS, DEFAULT_READER_DISPLAY.align),
    margin: oneOf(value.margin, MARGINS, DEFAULT_READER_DISPLAY.margin),
    layout: oneOf(value.layout, LAYOUTS, DEFAULT_READER_DISPLAY.layout),
    pageLayout: oneOf(value.pageLayout, ["single", "double"], "single"),
  };
}

/** Body for `PUT /settings/reading` and `PUT /books/:id/settings`. */
export function readerPreferences(display: EpubDisplaySettings) {
  return {
    version: 1,
    epub: {
      theme: display.theme,
      fontFace: display.fontFace,
      fontPct: display.fontPct,
      lineHeightPct: display.lineHeightPct,
      letterSpacing: display.letterSpacing,
      align: display.align,
      margin: display.margin,
      layout: display.layout,
      pageLayout: display.pageLayout,
    },
  };
}

/** Closest preset, so saved percentages still show a meaningful selected option. */
export function closestPreset(
  presets: ReadonlyArray<{ value: number; label: string }>,
  value: number,
): number {
  return presets.reduce((best, preset) =>
    Math.abs(preset.value - value) < Math.abs(best.value - value) ? preset : best,
  ).value;
}
