"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties, MouseEvent as ReactMouseEvent } from "react";
import { TextLayer, setLayerDimensions } from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import type { ReaderSelectionAnchor } from "@/components/reader/reader-contract";
import { Button } from "@/components/ui/button";
import type { Highlight, HighlightColor } from "@/lib/api";
import { HIGHLIGHT_FILL, selectionRectsFromTextLayer } from "@/lib/highlight-colors";
import type { PdfHighlightRect } from "@/lib/highlight-colors";
import { cn } from "@/lib/utils";
import { canvasBitmap, devicePixelRatioNow, releaseCanvas } from "./pdf-canvas";
import type { PageSize } from "./pdf-canvas";
import { highlightAt } from "./pdf-gestures";
import "./pdf-text-layer.css";

type PdfHighlight = Pick<Highlight, "id" | "color"> & {
  position: { page: number; rects?: Array<PdfHighlightRect> };
};

/** Finger slop around a highlight, in CSS px. */
const TAP_SLOP = 4;

type Props = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  /** Unscaled page size the parent laid this page out with (a guess until measured). */
  size: PageSize;
  scale: number;
  /** Most bitmap pixels this page may use. */
  maxPixels: number;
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
  onHighlightActivate?: (id: string, anchor: ReaderSelectionAnchor) => void;
  /** The real page size differs from `size`; painting waits until it matches. */
  onMeasured: (pageNumber: number, size: PageSize) => void;
  /** The page is painted, or shows its error. */
  onSettled?: (pageNumber: number) => void;
  /** pdf.js remembers a page it could not read, so a retry needs a fresh document. */
  onReopen: () => void;
};

export function samePageSize(a: PageSize, b: PageSize): boolean {
  return Math.abs(a.width - b.width) < 0.01 && Math.abs(a.height - b.height) < 0.01;
}

export function PdfPageView({
  pdf,
  pageNumber,
  size,
  scale,
  maxPixels,
  highlights,
  bookmarked = false,
  darkRender = false,
  onSelectionChange,
  onPageClick,
  onHighlightActivate,
  onMeasured,
  onSettled,
  onReopen,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  /** What failed: reading the page from the file, or painting it. */
  const [failure, setFailure] = useState<"read" | "paint" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const { width: pageWidth, height: pageHeight } = size;

  // Runs only when the page leaves the screen, not on every zoom.
  useEffect(() => {
    const canvas = canvasRef.current;
    let page: PDFPageProxy | null = null;
    let gone = false;
    void pdf
      .getPage(pageNumber)
      .then((loaded) => {
        page = loaded;
        if (gone) {
          loaded.cleanup();
        }
      })
      .catch(() => {
        /* The render effect reports it. */
      });
    return () => {
      gone = true;
      if (canvas) {
        releaseCanvas(canvas);
      }
      // Drops decoded images and drawing commands (pdf.js waits for a cancelled render).
      page?.cleanup();
    };
  }, [pdf, pageNumber]);

  useEffect(() => {
    let cancelled = false;
    let renderTask: ReturnType<PDFPageProxy["render"]> | null = null;
    let textLayer: TextLayer | null = null;

    void (async () => {
      const canvas = canvasRef.current;
      const textLayerDiv = textLayerRef.current;
      const pageBox = rootRef.current;
      if (!canvas || !textLayerDiv || !pageBox) {
        return;
      }

      const fail = (kind: "read" | "paint") => {
        if (cancelled) {
          return;
        }
        releaseCanvas(canvas);
        textLayerDiv.replaceChildren();
        setFailure(kind);
        onSettled?.(pageNumber);
      };

      let pdfPage: PDFPageProxy;
      try {
        pdfPage = await pdf.getPage(pageNumber);
      } catch {
        fail("read");
        return;
      }
      if (cancelled) {
        return;
      }

      const real = pdfPage.getViewport({ scale: 1 });
      if (!samePageSize(real, { width: pageWidth, height: pageHeight })) {
        onMeasured(pageNumber, { width: real.width, height: real.height });
        return;
      }

      // Paint at device pixels where the limit allows; CSS sizes the box, so a smaller bitmap
      // is only softer and never moves the text or highlight layers.
      const cssViewport = pdfPage.getViewport({ scale });
      const bitmap = canvasBitmap(
        cssViewport.width,
        cssViewport.height,
        devicePixelRatioNow(),
        maxPixels,
      );
      // Text already on the page scales with this while the new bitmap paints.
      pageBox.style.setProperty("--total-scale-factor", String(scale * pdfPage.userUnit));
      try {
        if (attempt > 0) {
          // A failed page keeps its broken drawing commands until told otherwise.
          pdfPage.cleanup();
        }
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        renderTask = pdfPage.render({
          canvas,
          viewport: pdfPage.getViewport({ scale: scale * bitmap.outputScale }),
        });
        await renderTask.promise;
      } catch {
        fail("paint");
        return;
      }
      if (cancelled) {
        return;
      }
      setFailure(null);

      try {
        textLayerDiv.replaceChildren();
        setLayerDimensions(textLayerDiv, cssViewport);
        textLayer = new TextLayer({
          textContentSource: pdfPage.streamTextContent({
            includeMarkedContent: true,
            disableNormalization: true,
          }),
          container: textLayerDiv,
          viewport: cssViewport,
        });
        await textLayer.render();
      } catch {
        // The page is still readable without selectable text.
      }
      if (!cancelled) {
        onSettled?.(pageNumber);
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
      textLayer?.cancel();
    };
  }, [pdf, pageNumber, pageWidth, pageHeight, scale, maxPixels, attempt, onMeasured, onSettled]);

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

  function handleClick(event: ReactMouseEvent<HTMLDivElement>) {
    if (failure || window.getSelection()?.isCollapsed === false) {
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    const hit =
      onHighlightActivate && box.width > 0 && box.height > 0
        ? highlightAt(
            pageHighlights,
            (event.clientX - box.left) / box.width,
            (event.clientY - box.top) / box.height,
            TAP_SLOP / box.width,
            TAP_SLOP / box.height,
          )
        : null;
    if (hit) {
      onHighlightActivate?.(hit.id, {
        top: box.top + hit.rect.y * box.height,
        left: box.left + hit.rect.x * box.width,
        width: hit.rect.w * box.width,
        height: hit.rect.h * box.height,
      });
      return;
    }
    onPageClick?.(pageNumber);
  }

  const boxStyle: CSSProperties = { width: pageWidth * scale, height: pageHeight * scale };

  return (
    <div
      ref={rootRef}
      className={cn("pdf-page bg-card shrink-0", darkRender && "pdf-page-dark")}
      style={boxStyle}
      data-page={pageNumber}
      onClick={handleClick}
      onPointerUp={handleSelection}
    >
      <canvas ref={canvasRef} aria-hidden />
      <div className="pdf-highlight-layer" aria-hidden>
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
      {failure ? (
        <div className="pdf-page-error" role="alert">
          <p>Couldn’t show page {pageNumber}. The rest of the book still works.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (failure === "read") {
                onReopen();
              } else {
                setAttempt((n) => n + 1);
              }
            }}
          >
            Try again
          </Button>
        </div>
      ) : null}
      {bookmarked ? (
        <div
          className="bg-r5-accent pointer-events-none absolute top-0 right-3 z-[2] h-8 w-4"
          style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%)" }}
          title="Bookmarked"
          aria-hidden
        />
      ) : null}
    </div>
  );
}
