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
  onPageClick?: (pageNumber: number) => void;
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
  onPageClick,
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

      // Paint vectors at device pixels, size the box in CSS pixels — avoids soft/blurry pages
      // when zoom is fractional (fit-width) or the display is retina.
      const outputScale = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);
      const cssViewport = pdfPage.getViewport({ scale });
      const paintViewport = pdfPage.getViewport({ scale: scale * outputScale });
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) {
        return;
      }

      canvas.width = Math.floor(paintViewport.width);
      canvas.height = Math.floor(paintViewport.height);
      canvas.style.width = `${cssViewport.width}px`;
      canvas.style.height = `${cssViewport.height}px`;
      pageBox.style.width = `${cssViewport.width}px`;
      pageBox.style.height = `${cssViewport.height}px`;
      pageBox.style.setProperty("--total-scale-factor", String(cssViewport.scale));

      context.setTransform(1, 0, 0, 1, 0, 0);
      renderTask = pdfPage.render({
        canvas,
        canvasContext: context,
        viewport: paintViewport,
      });
      await renderTask.promise;
      if (cancelled || gen !== renderGen.current) {
        return;
      }

      textLayerInstance.current?.cancel();
      textLayerDiv.replaceChildren();
      setLayerDimensions(textLayerDiv, cssViewport);
      setLayerDimensions(highlightLayerDiv, cssViewport);

      const layer = new TextLayer({
        textContentSource: pdfPage.streamTextContent({
          includeMarkedContent: true,
          disableNormalization: true,
        }),
        container: textLayerDiv,
        viewport: cssViewport,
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
      onClick={() => {
        if (window.getSelection()?.isCollapsed !== false) {
          onPageClick?.(pageNumber);
        }
      }}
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
