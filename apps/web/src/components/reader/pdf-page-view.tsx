"use client";

import { useCallback, useEffect, useRef } from "react";
import { TextLayer, setLayerDimensions } from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import type { Highlight, HighlightColor } from "@/lib/api";
import { HIGHLIGHT_FILL, selectionRectsFromTextLayer } from "@/lib/highlight-colors";
import type { PdfHighlightRect } from "@/lib/highlight-colors";
import { cn } from "@/lib/utils";
import "./pdf-text-layer.css";

type PdfHighlight = Pick<Highlight, "id" | "color"> & {
  position: { page: number; rects?: Array<PdfHighlightRect> };
};

type Props = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  highlights: Array<PdfHighlight>;
  bookmarked?: boolean;
  /** Inverts the painted canvas for low light; text layer stays selectable. */
  darkRender?: boolean;
  onSelectionChange?: (
    selection: {
      text: string;
      page: number;
      rects: Array<PdfHighlightRect>;
      anchor: { top: number; left: number; width: number; height: number };
    } | null,
  ) => void;
  /** Called when this page is the one most visible (scroll mode). */
  onVisible?: (pageNumber: number) => void;
  onRendered?: (pageNumber: number) => void;
};

export function PdfPageView({
  pdf,
  pageNumber,
  scale,
  highlights,
  bookmarked = false,
  darkRender = false,
  onSelectionChange,
  onVisible,
  onRendered,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const highlightLayerRef = useRef<HTMLDivElement>(null);
  const textLayerInstance = useRef<TextLayer | null>(null);
  const renderGen = useRef(0);

  useEffect(() => {
    let cancelled = false;
    let renderTask: ReturnType<PDFPageProxy["render"]> | null = null;
    const gen = ++renderGen.current;

    void (async () => {
      const canvas = canvasRef.current;
      const textLayerDiv = textLayerRef.current;
      const highlightLayerDiv = highlightLayerRef.current;
      const pageBox = rootRef.current;
      if (!canvas || !textLayerDiv || !highlightLayerDiv || !pageBox) {
        return;
      }

      let pdfPage: PDFPageProxy;
      try {
        pdfPage = await pdf.getPage(pageNumber);
      } catch {
        return;
      }
      if (cancelled || gen !== renderGen.current) {
        return;
      }

      const pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
      const viewport = pdfPage.getViewport({ scale });
      const context = canvas.getContext("2d");
      if (!context) {
        return;
      }

      const cssWidth = Math.floor(viewport.width);
      const cssHeight = Math.floor(viewport.height);
      canvas.width = Math.floor(cssWidth * pixelRatio);
      canvas.height = Math.floor(cssHeight * pixelRatio);
      canvas.style.width = `${cssWidth}px`;
      canvas.style.height = `${cssHeight}px`;
      pageBox.style.width = `${cssWidth}px`;
      pageBox.style.height = `${cssHeight}px`;
      pageBox.style.setProperty("--total-scale-factor", String(viewport.scale));

      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      renderTask = pdfPage.render({ canvas, canvasContext: context, viewport });
      await renderTask.promise;
      if (cancelled || gen !== renderGen.current) {
        return;
      }

      textLayerInstance.current?.cancel();
      textLayerDiv.replaceChildren();
      setLayerDimensions(textLayerDiv, viewport);
      setLayerDimensions(highlightLayerDiv, viewport);

      const layer = new TextLayer({
        textContentSource: pdfPage.streamTextContent({
          includeMarkedContent: true,
          disableNormalization: true,
        }),
        container: textLayerDiv,
        viewport,
      });
      textLayerInstance.current = layer;
      await layer.render();
      if (!cancelled) {
        onRendered?.(pageNumber);
      }
    })().catch(() => {
      // Rendering is cancelled when zoom, layout, or the mounted page changes.
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayerInstance.current?.cancel();
      textLayerInstance.current = null;
    };
  }, [pdf, pageNumber, scale, onRendered]);

  useEffect(() => {
    if (!onVisible) {
      return;
    }
    const el = rootRef.current;
    if (!el) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.4) {
            onVisible(pageNumber);
          }
        }
      },
      { threshold: [0.4, 0.6] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onVisible, pageNumber]);

  const handleSelection = useCallback(() => {
    const textLayer = textLayerRef.current;
    const pageBox = rootRef.current;
    if (!textLayer || !pageBox || !onSelectionChange) {
      return;
    }
    const text = window.getSelection()?.toString().replaceAll(/\s+/g, " ").trim() ?? "";
    if (!text) {
      return;
    }
    const rects = selectionRectsFromTextLayer(textLayer);
    if (rects.length === 0) {
      return;
    }
    const sel = window.getSelection();
    const range = sel && sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
    const bounds = range?.getBoundingClientRect();
    const box = pageBox.getBoundingClientRect();
    onSelectionChange({
      text,
      page: pageNumber,
      rects,
      anchor: bounds
        ? {
            top: bounds.top,
            left: bounds.left,
            width: bounds.width,
            height: bounds.height,
          }
        : { top: box.top, left: box.left, width: 0, height: 0 },
    });
  }, [onSelectionChange, pageNumber]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSelection = () => {
      clearTimeout(timer);
      timer = setTimeout(handleSelection, 120);
    };
    document.addEventListener("selectionchange", onSelection);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onSelection);
    };
  }, [handleSelection]);

  const pageHighlights = highlights.filter(
    (h) => h.position.page === pageNumber && h.position.rects?.length,
  );

  return (
    <div
      ref={rootRef}
      className={cn("pdf-page bg-card", darkRender && "pdf-page-dark")}
      data-page={pageNumber}
      onPointerUp={handleSelection}
    >
      <canvas ref={canvasRef} aria-hidden />
      <div ref={highlightLayerRef} className="pdf-highlight-layer" aria-hidden>
        {pageHighlights.map((h) =>
          (h.position.rects ?? []).map((r, i) => (
            <div
              key={`${h.id}-${i}`}
              className="pdf-highlight-rect"
              style={{
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.w * 100}%`,
                height: `${r.h * 100}%`,
                background: HIGHLIGHT_FILL[h.color as HighlightColor] ?? HIGHLIGHT_FILL.yellow,
              }}
            />
          )),
        )}
      </div>
      <div ref={textLayerRef} className="textLayer" />
      {bookmarked ? (
        <div
          className="bg-brand-accent pointer-events-none absolute top-0 right-3 z-[2] h-8 w-4"
          style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%)" }}
          title="Bookmarked"
          aria-hidden
        />
      ) : null}
    </div>
  );
}
