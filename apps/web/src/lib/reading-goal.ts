"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { readingGoalKey } from "@/lib/activity-queries";
import { api } from "@/lib/api";

/* ---------- Yearly reading goal (D129) ---------- */

export type GoalKind = "books" | "hours";

export type ReadingGoal = { kind: GoalKind; target: number };

export type ReadingGoalState = {
  /** This year in the account timezone, decided by the server */
  year: number;
  goal: ReadingGoal | null;
  progress: {
    /** Books, or hours rounded down to one decimal */
    done: number;
    status: "reached" | "on_track" | "behind";
    behind: number;
  } | null;
};

/** Same limits as the server. */
export const MAX_GOAL_TARGET: Record<GoalKind, number> = { books: 1000, hours: 8760 };

/** A gentle starting number, so setting a goal can be two taps. */
export const SUGGESTED_TARGET: Record<GoalKind, number> = { books: 12, hours: 50 };

const formatCount = (count: number) => count.toLocaleString("en");

/** "24 books", "1 hour" */
export function goalTargetLabel({ kind, target }: ReadingGoal): string {
  const unit = target === 1 ? kind.slice(0, -1) : kind;
  return `${formatCount(target)} ${unit}`;
}

/** "9 of 24 books in 2027" */
export function goalCountLabel(goal: ReadingGoal, done: number, year: number): string {
  return `${formatCount(done)} of ${goalTargetLabel(goal)} in ${year}`;
}

export function goalPaceLabel(progress: NonNullable<ReadingGoalState["progress"]>): string {
  if (progress.status === "reached") {
    return "Goal reached";
  }
  return progress.status === "behind" ? `${formatCount(progress.behind)} behind` : "On track";
}

/** Bar width, 0–100. Rounded down, so a full bar always means the goal is reached. */
export function goalPercent(goal: ReadingGoal, done: number): number {
  return Math.min(100, Math.max(0, Math.floor((done / goal.target) * 100)));
}

/** The typed number, or null when it isn't a whole number we accept. "1,000" is fine. */
export function parseGoalTarget(kind: GoalKind, text: string): number | null {
  const digits = text.trim().replaceAll(",", "");
  if (!/^\d{1,6}$/.test(digits)) {
    return null;
  }
  const target = Number(digits);
  return target >= 1 && target <= MAX_GOAL_TARGET[kind] ? target : null;
}

export function goalTargetError(kind: GoalKind): string {
  return `Enter a whole number from 1 to ${formatCount(MAX_GOAL_TARGET[kind])}.`;
}

export function useReadingGoal() {
  return useQuery({
    queryKey: readingGoalKey,
    queryFn: () => api<ReadingGoalState>("/activity/goal"),
    staleTime: 30_000,
  });
}

/** Set, change (`goal`) or remove (`null`) this year's goal. */
export function useSaveReadingGoal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (goal: ReadingGoal | null): Promise<ReadingGoalState | null> => {
      if (goal) {
        return api<ReadingGoalState>("/activity/goal", { method: "PUT", body: goal });
      }
      await api<void>("/activity/goal", { method: "DELETE" });
      return null;
    },
    // An older answer still on its way must not put the previous goal back
    onMutate: () => queryClient.cancelQueries({ queryKey: readingGoalKey }),
    onSuccess: (saved) => {
      queryClient.setQueryData<ReadingGoalState>(
        readingGoalKey,
        (previous) => saved ?? (previous && { ...previous, goal: null, progress: null }),
      );
    },
  });
}
