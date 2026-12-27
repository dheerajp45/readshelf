import type { PageLayout } from "./page-layout";

export type EpubReadMode = "pages" | "scroll";
export type EpubBookTheme = "light" | "dark" | "sepia";
/**
 * Serif / sans use system-safe stacks; publisher keeps the book’s own fonts. "atkinson" (Atkinson
 * Hyperlegible Next, shown as "Easy read") and "opendyslexic" ("Dyslexia friendly") are self-hosted (D128).
 */
export type EpubFontFace = "serif" | "sans" | "publisher" | "atkinson" | "opendyslexic";
export type EpubAlign = "left" | "justify";
/** Reading gutter inside the book page. Text measure stays constant; margins move the type block. */
export type EpubMargin = "narrow" | "medium" | "wide";

export type EpubDisplaySettings = {
  theme: EpubBookTheme;
  fontFace: EpubFontFace;
  fontPct: number;
  lineHeightPct: number;
  letterSpacing: number;
  align: EpubAlign;
  margin: EpubMargin;
  /** Scroll is the default; Pages is an explicit alternative (DESIGN_PLAN §7). */
  layout: EpubReadMode;
  pageLayout: PageLayout;
};
