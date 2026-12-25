/** Most pages kept mounted on each side of the current one in scroll mode. */
export const PDF_SCROLL_WINDOW = 5;

/**
 * Pages that get a canvas in scroll mode: everything on screen first, then the nearest
 * neighbours (next page before previous) while they fit in the shared pixel budget.
 */
export function pagesToMount({
  page,
  visible,
  pageCount,
  budget,
  pixelsFor,
  window = PDF_SCROLL_WINDOW,
}: {
  page: number;
  visible: Iterable<number>;
  pageCount: number;
  budget: number;
  pixelsFor: (page: number) => number;
  window?: number;
}): ReadonlySet<number> {
  const mounted = new Set(onScreenPages(page, visible, pageCount));
  let used = 0;
  for (const n of mounted) {
    used += pixelsFor(n);
  }
  for (let distance = 1; distance <= window; distance++) {
    for (const n of [page + distance, page - distance]) {
      if (n < 1 || n > pageCount || mounted.has(n)) {
        continue;
      }
      const cost = pixelsFor(n);
      if (used + cost <= budget) {
        mounted.add(n);
        used += cost;
      }
    }
  }
  return mounted;
}

/** The current page plus the pages the browser reports on screen. */
export function onScreenPages(
  page: number,
  visible: Iterable<number>,
  pageCount: number,
): Array<number> {
  return [...new Set([page, ...visible])].filter((n) => n >= 1 && n <= pageCount);
}
