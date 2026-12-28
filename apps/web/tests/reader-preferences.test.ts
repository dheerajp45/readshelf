import { describe, expect, it } from "vitest";
import {
  DEFAULT_READER_DISPLAY,
  READER_FONT_FACE_PRESETS,
  READER_FONT_PRESETS,
  closestPreset,
  readReaderDisplay,
  readPdfDisplay,
  readerPreferences,
} from "@/lib/reader-preferences";

describe("reading preferences", () => {
  it("returns defaults for missing or malformed data", () => {
    expect(readReaderDisplay(null)).toEqual(DEFAULT_READER_DISPLAY);
    expect(readReaderDisplay({ epub: "nope" })).toEqual(DEFAULT_READER_DISPLAY);
    expect(readReaderDisplay({})).toEqual(DEFAULT_READER_DISPLAY);
  });

  it("reads saved EPUB display settings", () => {
    expect(
      readReaderDisplay({
        version: 1,
        epub: {
          theme: "sepia",
          fontFace: "sans",
          fontPct: 115,
          lineHeightPct: 120,
          letterSpacing: 1,
          align: "justify",
        },
      }),
    ).toEqual({
      ...DEFAULT_READER_DISPLAY,
      theme: "sepia",
      fontFace: "sans",
      fontPct: 115,
      lineHeightPct: 120,
      letterSpacing: 1,
      align: "justify",
    });
  });

  it("clamps out-of-range values and rejects unknown enums", () => {
    expect(
      readReaderDisplay({
        epub: {
          theme: "purple",
          fontFace: "comic",
          fontPct: 900,
          lineHeightPct: 10,
          letterSpacing: -4,
          align: "center",
        },
      }),
    ).toEqual({
      ...DEFAULT_READER_DISPLAY,
      fontPct: 160,
      lineHeightPct: 80,
    });
  });

  it("round-trips through the stored shape", () => {
    const display = {
      ...DEFAULT_READER_DISPLAY,
      theme: "dark" as const,
      fontPct: 130,
      margin: "wide" as const,
      layout: "pages" as const,
    };
    expect(readReaderDisplay(readerPreferences(display))).toEqual(display);
  });

  it("uses scroll and safe margins for legacy or malformed EPUB preferences", () => {
    expect(readReaderDisplay({ epub: { margin: "huge", layout: "spread" } })).toMatchObject({
      margin: "medium",
      layout: "scroll",
    });
  });

  it("restores PDF settings and bounds malformed values", () => {
    expect(readPdfDisplay(null)).toMatchObject({
      mode: "scroll",
      fit: "width",
      darkRender: false,
      pageLayout: "single",
    });
    expect(
      readPdfDisplay({
        pdf: { mode: "pages", fit: "custom", zoom: 1.35, darkRender: true, pageLayout: "double" },
      }),
    ).toEqual({
      mode: "pages",
      fit: "custom",
      zoom: 1.35,
      darkRender: true,
      pageLayout: "double",
    });
    expect(
      readPdfDisplay({
        pdf: { mode: "spread", fit: "stretch", zoom: Infinity, darkRender: "true" },
      }),
    ).toEqual(readPdfDisplay(null));
  });

  it("keeps pageLayout on EPUB round-trip and rejects unknown values", () => {
    const display = {
      ...DEFAULT_READER_DISPLAY,
      layout: "pages" as const,
      pageLayout: "double" as const,
    };
    expect(readReaderDisplay(readerPreferences(display))).toEqual(display);
    expect(readReaderDisplay({ epub: { pageLayout: "triple" } })).toMatchObject({
      pageLayout: "single",
    });
  });

  it("saves and restores the easier-to-read fonts", () => {
    for (const fontFace of ["atkinson", "opendyslexic"] as const) {
      const display = { ...DEFAULT_READER_DISPLAY, fontFace };
      expect(readerPreferences(display).epub.fontFace).toBe(fontFace);
      expect(readReaderDisplay(readerPreferences(display))).toEqual(display);
    }
  });

  it("falls back to the default font for names an older or newer version saved", () => {
    for (const fontFace of ["comic", "Atkinson", "", 7, null]) {
      expect(readReaderDisplay({ epub: { fontFace } }).fontFace).toBe(
        DEFAULT_READER_DISPLAY.fontFace,
      );
    }
    // Rows saved before these fonts existed still read as they did.
    for (const fontFace of ["serif", "sans", "publisher"] as const) {
      expect(readReaderDisplay({ epub: { fontFace } }).fontFace).toBe(fontFace);
    }
  });

  it("offers every font with a plain label, once", () => {
    expect(READER_FONT_FACE_PRESETS.map((preset) => preset.value)).toEqual([
      "publisher",
      "serif",
      "sans",
      "atkinson",
      "opendyslexic",
    ]);
    expect(READER_FONT_FACE_PRESETS.slice(3).map((preset) => preset.label)).toEqual([
      "Easy read",
      "Dyslexia friendly",
    ]);
  });

  it("maps saved percentages to the nearest preset", () => {
    expect(closestPreset(READER_FONT_PRESETS, 112)).toBe(115);
    expect(closestPreset(READER_FONT_PRESETS, 87)).toBe(90);
    expect(closestPreset(READER_FONT_PRESETS, 126)).toBe(130);
  });
});
