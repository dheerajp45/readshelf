"use client";

import { useEffect, useRef } from "react";
import { TextLayer, setLayerDimensions } from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { Highlight, HighlightColor } from "@/lib/api";
import { HIGHLIGHT_FILL, selectionRectsFromTextLayer } from '@/lib/highlight-colors';
import type { PdfHighlightRect } from '@/lib/highlight-colors';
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
  onTextSelected?: (selection: {
    text: string;
    page: number;
    rects: Array<PdfHighlightRect>;
  }) => void;
  /** Called when this page is the one most visible (scroll mode). */
  onVisible?: (pageNumber: number) => void;
};

export function PdfPageView({
  pdf,
  pageNumber,
  scale,
  highlights,
  bookmarked = false,
  onTextSelected,
  onVisible,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const highlightLayerRef = useRef<HTMLDivElement>(null);
  const textLayerInstance = useRef<TextLayer | null>(null);
  const renderGen = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const gen = ++renderGen.current;

    void (async () => {
      const canvas = canvasRef.current;
      const textLayerDiv = textLayerRef.current;
      const highlightLayerDiv = highlightLayerRef.current;
      const pageBox = rootRef.current;
      if (!canvas || !textLayerDiv || !highlightLayerDiv || !pageBox) {return;}

      let pdfPage: PDFPageProxy;
      try {
        pdfPage = await pdf.getPage(pageNumber);
      } catch {
        return;
      }
      if (cancelled || gen !== renderGen.current) {return;}

      const pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
      const viewport = pdfPage.getViewport({ scale });
      const context = canvas.getContext("2d");
      if (!context) {return;}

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
      await pdfPage.render({ canvas, canvasContext: context, viewport }).promise;
      if (cancelled || gen !== renderGen.current) {return;}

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
    })();

    return () => {
      cancelled = true;
      textLayerInstance.current?.cancel();
      textLayerInstance.current = null;
    };
  }, [pdf, pageNumber, scale]);

  useEffect(() => {
    if (!onVisible) {return;}
    const el = rootRef.current;
    if (!el) {return;}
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

  function handleMouseUp() {
    const textLayer = textLayerRef.current;
    if (!textLayer || !onTextSelected) {return;}
    const text = window.getSelection()?.toString().trim() ?? "";
    if (!text) {return;}
    const rects = selectionRectsFromTextLayer(textLayer);
    if (rects.length === 0) {return;}
    onTextSelected({ text, page: pageNumber, rects });
  }

  const pageHighlights = highlights.filter(
    (h) => h.position.page === pageNumber && h.position.rects?.length,
  );

  return (
    <div
      ref={rootRef}
      className="pdf-page bg-card"
      data-page={pageNumber}
      onMouseUp={handleMouseUp}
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
          className="pointer-events-none absolute top-0 right-3 z-[2] h-8 w-4 bg-primary"
          style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 75%, 0 100%)" }}
          title="Bookmarked"
          aria-hidden
        />
      ) : null}
    </div>
  );
}
