"use client";

import { useId, useState } from "react";
import type { RefObject, SyntheticEvent } from "react";
import { useIsMobile } from "@/components/library/library-ui";
import { SegmentedControl } from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ApiError } from "@/lib/api";
import {
  SUGGESTED_TARGET,
  goalTargetError,
  parseGoalTarget,
  useSaveReadingGoal,
} from "@/lib/reading-goal";
import type { GoalKind, ReadingGoal, ReadingGoalState } from "@/lib/reading-goal";

const KINDS = [
  { value: "books", label: "Books" },
  { value: "hours", label: "Hours" },
] as const;

/** Set, change or remove the yearly goal (D129). A bottom sheet on phones. */
export function GoalDialog({
  state,
  open,
  onOpenChange,
  returnFocusRef,
}: {
  state: ReadingGoalState;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Its first button gets focus on close: saving or removing replaces the button that opened this. */
  returnFocusRef: RefObject<HTMLElement | null>;
}) {
  const isMobile = useIsMobile();
  const title = state.goal ? "Change your goal" : "Set a yearly goal";
  const description = `What would you like to read in ${state.year}? You can change or remove it any time.`;
  const form = <GoalForm current={state.goal} onDone={() => onOpenChange(false)} />;
  const focus = {
    // Focus the panel, not a field, so phones don't open the keyboard over it
    onOpenAutoFocus: (event: Event) => {
      event.preventDefault();
      (event.currentTarget as HTMLElement | null)?.focus();
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      returnFocusRef.current?.querySelector("button")?.focus();
    },
  };

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="bottom" className="gap-3" {...focus}>
          <SheetHeader className="px-5 pt-2 pr-14 pb-1">
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          <div className="px-5 pb-1">{form}</div>
        </SheetContent>
      </Sheet>
    );
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm" {...focus}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}

/** Unmounts with the dialog, so every open starts from the saved goal. */
function GoalForm({ current, onDone }: { current: ReadingGoal | null; onDone: () => void }) {
  const ids = useId();
  const save = useSaveReadingGoal();
  const [kind, setKind] = useState<GoalKind>(current?.kind ?? "books");
  const [drafts, setDrafts] = useState<Record<GoalKind, string>>({
    books: String(SUGGESTED_TARGET.books),
    hours: String(SUGGESTED_TARGET.hours),
    ...(current ? { [current.kind]: String(current.target) } : {}),
  });
  const [invalid, setInvalid] = useState(false);

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    const target = parseGoalTarget(kind, drafts[kind]);
    if (target === null) {
      setInvalid(true);
      document.getElementById(`${ids}-target`)?.focus();
      return;
    }
    save.mutate({ kind, target }, { onSuccess: onDone });
  }

  const removing = save.isPending && save.variables === null;
  const failure =
    save.error instanceof ApiError
      ? save.error.message
      : save.error
        ? "Couldn't save your goal. Try again."
        : null;

  return (
    <form onSubmit={submit} noValidate className="grid gap-5">
      <SegmentedControl
        label="Goal type"
        value={kind}
        options={KINDS}
        disabled={save.isPending}
        onChange={(next) => {
          setKind(next);
          setInvalid(false);
        }}
        className="flex w-full [&>label]:min-h-11 [&>label]:flex-1"
      />

      <div className="grid gap-1.5">
        <Label htmlFor={`${ids}-target`} className="text-[13px] font-medium text-r5-fg">
          {kind === "books" ? "Number of books" : "Number of hours"}
        </Label>
        <Input
          id={`${ids}-target`}
          inputSize="lg"
          inputMode="numeric"
          autoComplete="off"
          maxLength={7}
          value={drafts[kind]}
          disabled={save.isPending}
          aria-invalid={invalid || undefined}
          aria-describedby={`${ids}-hint`}
          onChange={(event) => {
            setDrafts({ ...drafts, [kind]: event.target.value });
            setInvalid(false);
          }}
        />
        <p id={`${ids}-hint`} className="text-[13px] leading-[1.5] text-r5-fg-muted">
          {invalid ? (
            <span role="alert" className="text-r5-danger">
              {goalTargetError(kind)}
            </span>
          ) : kind === "books" ? (
            "A book counts when you reach its end."
          ) : (
            "Reading here and the paper reading you log both count."
          )}
        </p>
      </div>

      {failure ? (
        <p role="alert" className="text-[13px] leading-[1.5] text-r5-danger">
          {failure}
        </p>
      ) : null}

      <div className="grid gap-2">
        <Button type="submit" size="lg" className="w-full" disabled={save.isPending}>
          {save.isPending && !removing ? "Saving…" : current ? "Save goal" : "Set goal"}
        </Button>
        {current ? (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="w-full"
            disabled={save.isPending}
            onClick={() => save.mutate(null, { onSuccess: onDone })}
          >
            {removing ? "Removing…" : "Remove goal"}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
