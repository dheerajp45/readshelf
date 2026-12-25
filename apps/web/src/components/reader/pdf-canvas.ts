/** Canvas size limits, so a zoomed or oversized PDF can't exhaust the browser's memory. */

export type PageSize = { width: number; height: number };

export type CanvasLimits = {
  /** Most bitmap pixels one page may use. */
  page: number;
  /** Most bitmap pixels all mounted pages may use together (4 bytes each). */
  total: number;
};

/** 5.24 megapixels: about 20 MB a page, 60 MB in total. */
export const PHONE_CANVAS_LIMITS: CanvasLimits = { page: 5_242_880, total: 3 * 5_242_880 };
/** 16.7 megapixels: about 64 MB a page, 192 MB in total. */
export const DESKTOP_CANVAS_LIMITS: CanvasLimits = { page: 16_777_216, total: 3 * 16_777_216 };

const MAX_CANVAS_SIDE = 16_384;
const MAX_PIXEL_RATIO = 3;
const PHONE_SCREEN_SIDE = 600;

export function canvasLimitsFor(coarsePointer: boolean, shortestScreenSide: number): CanvasLimits {
  return coarsePointer || shortestScreenSide <= PHONE_SCREEN_SIDE
    ? PHONE_CANVAS_LIMITS
    : DESKTOP_CANVAS_LIMITS;
}

/** Limits for this device. */
export function deviceCanvasLimits(): CanvasLimits {
  if (typeof window === "undefined") {
    return DESKTOP_CANVAS_LIMITS;
  }
  return canvasLimitsFor(
    window.matchMedia("(pointer: coarse)").matches,
    Math.min(window.screen.width, window.screen.height),
  );
}

export function devicePixelRatioNow(): number {
  return typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
}

/**
 * Bitmap size for a page shown at `cssWidth` × `cssHeight`. `outputScale` is bitmap pixels per
 * CSS pixel; it drops below the device ratio (even below 1) when the page would pass the limit.
 */
export function canvasBitmap(
  cssWidth: number,
  cssHeight: number,
  pixelRatio: number,
  maxPixels: number,
): PageSize & { outputScale: number } {
  const width = Math.max(1, cssWidth);
  const height = Math.max(1, cssHeight);
  const outputScale = Math.min(
    MAX_PIXEL_RATIO,
    Math.max(1, pixelRatio || 1),
    Math.sqrt(maxPixels / (width * height)),
    MAX_CANVAS_SIDE / Math.max(width, height),
  );
  return {
    width: Math.max(1, Math.floor(width * outputScale)),
    height: Math.max(1, Math.floor(height * outputScale)),
    outputScale,
  };
}

/** Free a canvas bitmap now; Safari otherwise keeps it until garbage collection. */
export function releaseCanvas(canvas: PageSize): void {
  canvas.width = 0;
  canvas.height = 0;
}
