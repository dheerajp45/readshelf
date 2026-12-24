"use client";

/** Quiet page-shaped placeholder while the book downloads and restores (D109). */
export function ReaderLoadingSkeleton({
  title,
  detail,
  downloadPct,
}: {
  title: string;
  detail: string;
  downloadPct?: number;
}) {
  const showPct = typeof downloadPct === "number" && downloadPct > 0;
  return (
    <div className="reader-loading-skeleton" role="status" aria-live="polite" aria-busy="true">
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
        <p className="reader-loading-title">{title}</p>
        <p className="reader-loading-detail">{detail}</p>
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
          {showPct ? `${downloadPct}% of the file` : "This usually takes a moment."}
        </p>
      </div>
    </div>
  );
}
