/** 41_234_567 → "39.3 MB" */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) {return `${bytes} B`;}
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

const dateFormatter = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

/** Stable small hash → pick a cover color for a book. */
export function hashToIndex(value: string, buckets: number): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {hash = (hash * 31 + value.charCodeAt(i)) | 0;}
  return Math.abs(hash) % buckets;
}
