"use client";

import { useCallback, useRef, useState } from "react";
import type { EpubDisplaySettings } from "@/components/reader/epub-types";
import { useReaderDisplaySaver } from "@/hooks/use-reader-display-saver";
import { readPdfDisplay, readReaderDisplay, readerPreferences } from "@/lib/reader-preferences";
import type { PdfDisplaySettings } from "@/lib/reader-preferences";

/** This book's display settings for both formats. Changes save themselves. */
export function useReaderDisplay(bookId: string, preferences: unknown) {
  const { schedule, error, retry } = useReaderDisplaySaver(bookId);
  const [display, setDisplay] = useState(() => readReaderDisplay(preferences));
  const [pdf, setPdf] = useState(() => readPdfDisplay(preferences));
  const stored = useRef<Record<string, unknown>>(
    preferences && typeof preferences === "object" ? { ...preferences } : {},
  );

  function updateDisplay(next: EpubDisplaySettings) {
    setDisplay(next);
    stored.current = { ...stored.current, ...readerPreferences(next) };
    schedule(stored.current);
  }

  function updatePdf(change: Partial<PdfDisplaySettings>) {
    const next = { ...pdf, ...change };
    setPdf(next);
    stored.current = { ...stored.current, version: 1, pdf: next };
    schedule(stored.current);
  }

  /** Fit modes report the scale they picked; that isn't a setting to save. */
  const onZoomChange = useCallback((zoom: number) => {
    setPdf((current) => (current.zoom === zoom ? current : { ...current, zoom }));
  }, []);

  return { display, pdf, updateDisplay, updatePdf, onZoomChange, error, retry };
}
