export type EpubReadMode = "pages" | "scroll";
export type EpubBookTheme = "light" | "dark" | "sepia";
/** Serif / sans use system-safe stacks; publisher keeps the book’s own fonts. */
export type EpubFontFace = "serif" | "sans" | "publisher";
export type EpubAlign = "left" | "justify";

export type EpubDisplaySettings = {
  theme: EpubBookTheme;
  fontFace: EpubFontFace;
  fontPct: number;
  lineHeightPct: number;
  letterSpacing: number;
  align: EpubAlign;
};
