/**
 * Typed access to epub.js internals that the library's own types don't expose
 * (`rendition.manager`, `rendition.getContents`). Keep every cast in this file.
 */
import type { Rendition } from "epubjs";
import type { EpubContentsLike } from "@/components/reader/epub-theme";

export type EpubContents = EpubContentsLike & {
  window?: Window;
  content?: Element;
  sectionIndex?: number;
  range?: (cfi: string, ignoreClass?: string) => Range;
  cfiFromRange?: (range: Range, ignoreClass?: string) => string;
};

export type EpubManager = {
  container?: HTMLElement;
  scrollTop?: number;
};

/** The one place that views an epub.js object through our description of its internals. */
export function internalsOf<T>(value: unknown): T {
  return value as T;
}

/** Where a rendition's location reports start. */
export type EpubLocation = {
  start: {
    index: number;
    cfi: string;
    displayed?: { page: number; total: number };
  };
  atEnd?: boolean;
};

export function getRenditionManager(rendition: Rendition): EpubManager | null {
  return (rendition as Rendition & { manager?: EpubManager }).manager ?? null;
}

/**
 * epub.js types currentLocation() as DisplayedLocation, but the runtime value
 * carries `start`/`atEnd` like the "relocated" event. Parse it at this boundary
 * instead of casting the whole shape.
 */
export function asEpubLocation(value: unknown): EpubLocation | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const { start, atEnd } = value as {
    start?: { index?: unknown; cfi?: unknown; displayed?: EpubLocation["start"]["displayed"] };
    atEnd?: unknown;
  };
  if (!start || typeof start.cfi !== "string" || typeof start.index !== "number") {
    return null;
  }
  return {
    start: { index: start.index, cfi: start.cfi, displayed: start.displayed },
    atEnd: atEnd === true ? true : undefined,
  };
}

export function getManagerContainer(rendition: Rendition): HTMLElement | null {
  return getRenditionManager(rendition)?.container ?? null;
}

/** Mounted chapter contents (epub.js returns one object or an array). */
export function getRenditionContents(rendition: Rendition | null): Array<EpubContents> {
  if (!rendition) {
    return [];
  }
  const contents = (
    rendition as Rendition & { getContents?: () => Array<EpubContents> | EpubContents }
  ).getContents?.();
  if (!contents) {
    return [];
  }
  return Array.isArray(contents) ? contents : [contents];
}
