"use client";

import { Button } from "@/components/ui/button";

/** Quiet page-shaped placeholder while the book downloads and restores (D109). */
export function ReaderLoadingSkeleton({
  title,
  detail,
  download,
  onCancel,
}: {
  title: string;
  detail: string;
  download?: { loaded: number; total: number | null };
  onCancel?: () => void;
}) {
  const loaded = download?.loaded ?? 0;
  const downloadPct = download?.total
    ? Math.min(100, Math.round((loaded / download.total) * 100))
    : 0;
  const showPct = downloadPct > 0;
  return (
    <div className="reader-loading-skeleton" aria-busy="true">
      <div className="reader-loading-pages" aria-hidden="true">
        <div className="reader-loading-page">
          <span className="reader-loading-line reader-loading-line-lg" />
          <span className="reader-loading-line" />
          <span className="reader-loading-line" />
          <span className="reader-loading-line reader-loading-line-md" />
          <span className="reader-loading-line" />
          <span className="reader-loading-line reader-loading-line-sm" />
          <span className="reader-loading-line" />
          <span className="reader-loading-line reader-loading-line-md" />
        </div>
        <div className="reader-loading-page reader-loading-page-secondary">
          <span className="reader-loading-line" />
          <span className="reader-loading-line reader-loading-line-md" />
          <span className="reader-loading-line" />
          <span className="reader-loading-line reader-loading-line-sm" />
          <span className="reader-loading-line" />
          <span className="reader-loading-line reader-loading-line-md" />
        </div>
      </div>
      <div className="reader-loading-copy">
        <div role="status">
          <p className="reader-loading-title">{title}</p>
          <p className="reader-loading-detail">{detail}</p>
        </div>
        {showPct ? (
          <div
            className="reader-linear-progress reader-loading-progress"
            role="progressbar"
            aria-label="Downloading your book"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={downloadPct}
          >
            <span style={{ width: `${Math.max(4, downloadPct)}%` }} />
          </div>
        ) : null}
        <p className="reader-loading-meta font-mono tabular-nums">
          {showPct
            ? `${downloadPct}% of the file`
            : loaded > 0
              ? `${(loaded / 1_000_000).toFixed(1)} MB downloaded`
              : "This usually takes a moment."}
        </p>
        {onCancel ? (
          <Button variant="outline" size="md" className="reader-loading-cancel" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </div>
  );
}
