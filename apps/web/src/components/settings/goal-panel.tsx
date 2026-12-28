"use client";

import { useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { GoalDialog } from "@/components/goal/goal-dialog";
import { SettingsPanel, SettingsRow } from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { goalCountLabel, useReadingGoal } from "@/lib/reading-goal";

/** Set, change or remove the yearly goal from Settings (D129). */
export function GoalPanel() {
  const query = useReadingGoal();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const goal = query.data?.goal;
  const progress = query.data?.progress;

  return (
    <SettingsPanel>
      <SettingsRow
        label="Yearly goal"
        description={
          goal && progress && query.data
            ? goalCountLabel(goal, progress.done, query.data.year)
            : "Choose a number of books or hours for the year. Your progress shows on Home."
        }
      >
        {query.data ? (
          <div ref={container}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-11 w-full sm:min-h-8 sm:w-auto"
              onClick={() => setOpen(true)}
            >
              {goal ? "Change or remove goal" : "Set a yearly goal"}
            </Button>
            <GoalDialog
              state={query.data}
              open={open}
              onOpenChange={setOpen}
              returnFocusRef={container}
            />
          </div>
        ) : query.isError ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 w-full sm:min-h-8 sm:w-auto"
            onClick={() => void query.refetch()}
          >
            <RefreshCw strokeWidth={1.75} aria-hidden="true" />
            Couldn&apos;t load. Try again
          </Button>
        ) : (
          <Skeleton className="h-9 w-36" />
        )}
      </SettingsRow>
    </SettingsPanel>
  );
}
