export type PageLayout = "single" | "double";

export const SPREAD_MIN_WIDTH = 900;
export const PDF_SPREAD_GAP = 16;

export function effectivePageLayout(layout: PageLayout, mode: string, width: number): PageLayout {
  return mode === "pages" && width >= SPREAD_MIN_WIDTH ? layout : "single";
}

export function pdfSpreadPages(page: number, count: number, layout: PageLayout): Array<number> {
  if (count < 1) {
    return [];
  }
  const current = Math.min(count, Math.max(1, Math.trunc(page)));
  const first = layout === "double" ? current - ((current - 1) % 2) : current;
  return layout === "double" && first < count ? [first, first + 1] : [first];
}

export function turnPdfPage(page: number, count: number, layout: PageLayout, direction: number) {
  const pages = pdfSpreadPages(page, count, layout);
  if (!pages.length) {
    return 1;
  }
  const target =
    direction > 0
      ? (pages.at(-1) ?? page) + 1
      : (pages.at(0) ?? page) - (layout === "double" ? 2 : 1);
  return target < 1 || target > count ? page : target;
}
