"use client";

import { useRef, useState } from "react";
import { AlertCircle, Check, RefreshCw, Target } from "lucide-react";
import { GoalDialog } from "@/components/goal/goal-dialog";
import { ActivityBanner } from "@/components/home/activity-sections";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { goalCountLabel, goalPaceLabel, goalPercent, useReadingGoal } from "@/lib/reading-goal";
import type { ReadingGoalState } from "@/lib/reading-goal";
import { cn } from "@/lib/utils";

/** This year's goal on Home, or a quiet link to set one (D129). */
export function GoalCard() {
  const query = useReadingGoal();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);

  if (query.isPending) {
    return (
      <div
        aria-busy="true"
        aria-label="Loading your goal"
        className="grid gap-3 rounded-r5-lg border border-r5-border bg-r5-surface p-4 sm:p-5"
      >
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-1.5 w-full rounded-r5-pill" />
      </div>
    );
  }
  // With a goal already on screen, a failed refresh keeps showing it
  if (!query.data) {
    return (
      <ActivityBanner
        tone="danger"
        role="alert"
        icon={<AlertCircle strokeWidth={1.75} />}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 sm:min-h-8"
            onClick={() => void query.refetch()}
          >
            <RefreshCw strokeWidth={1.75} />
            Try again
          </Button>
        }
      >
        Couldn&apos;t load your yearly goal.
      </ActivityBanner>
    );
  }

  const { goal, progress } = query.data;
  return (
    <div ref={container} className="min-w-0">
      {goal && progress ? (
        <GoalSummary
          year={query.data.year}
          goal={goal}
          progress={progress}
          onChange={() => setOpen(true)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-r5-sm px-1 text-[14px] font-medium text-r5-fg-muted transition-colors duration-150 hover:text-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
        >
          <Target className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Set a yearly goal
        </button>
      )}
      <GoalDialog
        state={query.data}
        open={open}
        onOpenChange={setOpen}
        returnFocusRef={container}
      />
    </div>
  );
}

function GoalSummary({
  year,
  goal,
  progress,
  onChange,
}: {
  year: number;
  goal: NonNullable<ReadingGoalState["goal"]>;
  progress: NonNullable<ReadingGoalState["progress"]>;
  onChange: () => void;
}) {
  const count = goalCountLabel(goal, progress.done, year);
  const reached = progress.status === "reached";
  return (
    <section
      aria-labelledby="home-goal-heading"
      className="grid gap-3 rounded-r5-lg border border-r5-border bg-r5-surface p-4 sm:p-5"
    >
      <div className="flex items-center justify-between gap-4">
        <h2
          id="home-goal-heading"
          className="text-[16px] font-semibold tracking-[-0.015em] text-r5-fg"
        >
          Yearly goal
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="-my-1.5 -mr-3"
          aria-label="Change yearly goal"
          onClick={onChange}
        >
          Change
        </Button>
      </div>
      <p className="text-[15px] font-medium text-r5-fg tabular-nums">{count}</p>
      <Progress
        size="md"
        tone="accent"
        value={goalPercent(goal, progress.done)}
        aria-label="Yearly goal progress"
        aria-valuetext={count}
      />
      <p
        className={cn(
          "flex items-center gap-1.5 text-[13px]",
          reached ? "font-medium text-r5-success" : "text-r5-fg-muted",
        )}
      >
        {reached ? <Check className="size-4" strokeWidth={1.75} aria-hidden="true" /> : null}
        {goalPaceLabel(progress)}
      </p>
    </section>
  );
}
