import type { HighlightColor } from "@/lib/api";

/** Soft fills so black ink stays readable on the page. */
export const HIGHLIGHT_FILL: Record<HighlightColor, string> = {
  yellow: "rgba(255, 214, 84, 0.42)",
  green: "rgba(134, 222, 172, 0.42)",
  blue: "rgba(147, 197, 253, 0.42)",
  pink: "rgba(249, 168, 212, 0.4)",
};

/** Functional annotation colours — deliberately separate from the orange brand accent. */
export const HIGHLIGHT_ORDER: ReadonlyArray<HighlightColor> = ["yellow", "green", "blue", "pink"];

export const HIGHLIGHT_LABEL: Record<HighlightColor, string> = {
  yellow: "Yellow",
  green: "Green",
  blue: "Blue",
  pink: "Pink",
};

/** Dot / swatch colour in the UI chrome (annotation rows and pickers). */
export const HIGHLIGHT_DOT: Record<HighlightColor, string> = {
  yellow: "#d99a1f",
  green: "#2f9e6a",
  blue: "#3b82f6",
  pink: "#e05589",
};

export type PdfHighlightRect = { x: number; y: number; w: number; h: number };

/**
 * Exact selection geometry via Range#getClientRects (not whole text-layer spans).
 * That way a partial word pick does not expand to the full span, and table
 * gutters are not filled in by aggressive same-line merging.
 */
export function selectionRectsFromTextLayer(textLayer: HTMLElement): Array<PdfHighlightRect> {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) {return [];}
  const range = sel.getRangeAt(0);
  const box = textLayer.getBoundingClientRect();
  if (box.width < 1 || box.height < 1) {return [];}

  const raw: Array<PdfHighlightRect> = [];
  for (const rect of Array.from(range.getClientRects())) {
    if (rect.width < 0.5 || rect.height < 0.5) {continue;}

    const left = Math.max(rect.left, box.left);
    const right = Math.min(rect.right, box.right);
    const top = Math.max(rect.top, box.top);
    const bottom = Math.min(rect.bottom, box.bottom);
    if (right - left < 0.5 || bottom - top < 0.5) {continue;}

    // Slight vertical tighten — selection boxes are taller than the ink
    const padY = (bottom - top) * 0.12;
    raw.push({
      x: (left - box.left) / box.width,
      y: (top - box.top + padY) / box.height,
      w: (right - left) / box.width,
      h: Math.max((bottom - top - padY * 2) / box.height, 0.004),
    });
    if (raw.length >= 80) {break;}
  }

  return mergeNearRects(raw);
}

/** Viewport bounding box of the current selection (for the contextual toolbar). */
export function selectionViewportRect(): DOMRect | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) {return null;}
  const rect = sel.getRangeAt(0).getBoundingClientRect();
  if (rect.width < 1 && rect.height < 1) {return null;}
  return rect;
}

/**
 * Merge only rects that almost touch (letter spacing).
 * Do NOT bridge table column gutters or other wide gaps.
 */
function mergeNearRects(rects: Array<PdfHighlightRect>): Array<PdfHighlightRect> {
  if (rects.length <= 1) {return rects;}
  // ~0.35% of page width ≈ a couple of pixels at typical zoom — letter gap, not column gap
  const maxGapX = 0.0035;
  const maxLineDelta = 0.005;

  const sorted = [...rects].sort((a, b) => a.y - b.y || a.x - b.x);
  const out: Array<PdfHighlightRect> = [];
  let cur = { ...sorted[0]! };

  for (let i = 1; i < sorted.length; i++) {
    const r = sorted[i]!;
    const sameLine = Math.abs(r.y - cur.y) < maxLineDelta && Math.abs(r.h - cur.h) < 0.01;
    const gap = r.x - (cur.x + cur.w);
    if (sameLine && gap >= -0.001 && gap <= maxGapX) {
      const right = Math.max(cur.x + cur.w, r.x + r.w);
      cur.x = Math.min(cur.x, r.x);
      cur.w = right - cur.x;
      cur.y = Math.min(cur.y, r.y);
      cur.h = Math.max(cur.h, r.h);
    } else {
      out.push(cur);
      cur = { ...r };
    }
  }
  out.push(cur);
  return out.slice(0, 40);
}
