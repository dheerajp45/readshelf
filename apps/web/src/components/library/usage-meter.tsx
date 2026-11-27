import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "41 MB of 250 MB" with a thin bar. Turns to the danger color above 90%. */
export function UsageMeter({ used, quota, className }: { used: number; quota: number; className?: string }) {
  const ratio = Math.min(1, used / quota);
  const nearlyFull = ratio >= 0.9;

  return (
    <div className={cn("hidden w-40 sm:block", className)}>
      <p className="text-right text-[13px] text-muted-foreground tabular-nums">
        {formatBytes(used)} of {formatBytes(quota)}
      </p>
      <div
        className="mt-1.5 h-1 rounded-full bg-muted"
        role="meter"
        aria-label="Library storage used"
        aria-valuemin={0}
        aria-valuemax={quota}
        aria-valuenow={used}
      >
        <div
          className={cn("h-full rounded-full", nearlyFull ? "bg-destructive" : "bg-primary")}
          style={{ width: `${Math.max(ratio * 100, used > 0 ? 2 : 0)}%` }}
        />
      </div>
    </div>
  );
}
