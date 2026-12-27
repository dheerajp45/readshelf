"use client";

import { useState } from "react";
import { Check, MoreHorizontal } from "lucide-react";
import { useIsMobile } from "@/components/library/library-ui";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { HighlightItem, ReviewFrequency } from "@/lib/highlight-queries";
import { SELECTED_CONTROL } from "@/lib/selected-control";
import { cn } from "@/lib/utils";

const CHOICES: ReadonlyArray<{ value: ReviewFrequency; label: string }> = [
  { value: "normal", label: "Show as usual" },
  { value: "less", label: "Less from this book" },
  { value: "never", label: "Never from this book" },
];

/** How often a book comes up in Today's highlights (D123). A bottom sheet on phones. */
export function BookFrequencyMenu({
  book,
  onChange,
}: {
  book: HighlightItem["book"];
  onChange: (frequency: ReviewFrequency) => void;
}) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  function choose(value: string) {
    setOpen(false);
    const next = CHOICES.find((choice) => choice.value === value)?.value;
    if (next && next !== book.reviewFrequency) {
      onChange(next);
    }
  }

  const trigger = (
    <Button type="button" variant="ghost" size="icon-lg" aria-label={`How often to show ${book.title}`}>
      <MoreHorizontal strokeWidth={1.75} />
    </Button>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="bottom" showCloseButton={false} className="gap-0 px-2 pt-0">
          <SheetHeader className="px-3 pt-4 pb-3 text-left">
            <SheetTitle className="truncate text-[16px]">{book.title}</SheetTitle>
            <SheetDescription>How often should this book come up in your review?</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-1 pb-2">
            {CHOICES.map(({ value, label }) => {
              const selected = value === book.reviewFrequency;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => choose(value)}
                  className={cn(
                    "flex min-h-12 items-center justify-between rounded-r5-md px-3 text-left text-[15px] font-medium transition-colors duration-150 active:bg-r5-muted",
                    "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
                    selected ? SELECTED_CONTROL : "text-r5-fg",
                  )}
                >
                  {label}
                  {selected ? <Check className="size-4" strokeWidth={2} aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="truncate">{book.title}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={book.reviewFrequency} onValueChange={choose}>
          {CHOICES.map(({ value, label }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
