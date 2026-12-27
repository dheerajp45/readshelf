"use client";

import type { CSSProperties } from "react";
import type { EpubFontFace } from "@/components/reader/epub-types";
import { FONT_STACKS } from "@/components/reader/epub-theme";
import { READER_FONT_FACE_PRESETS } from "@/lib/reader-preferences";
import { SELECTED_CONTROL } from "@/lib/selected-control";
import { cn } from "@/lib/utils";
import "./reader-fonts.css";

/** Each name is set in its own typeface, so the reader sees it before choosing. */
const PREVIEW: Record<EpubFontFace, { className?: string; style?: CSSProperties }> = {
  publisher: { className: "font-sans" }, // the book's own fonts can't be shown; this is the app's
  serif: { className: "font-serif" },
  sans: { className: "font-sans" },
  atkinson: { style: { fontFamily: FONT_STACKS.atkinson ?? undefined } },
  opendyslexic: { style: { fontFamily: FONT_STACKS.opendyslexic ?? undefined } },
};

/**
 * Book font choices for the Display panel: two columns, 44px tall, the last (longest) name on its own
 * row. Rows have a fixed height and the chosen one is marked with an inset ring, so nothing moves
 * when a font is picked or a face finishes loading.
 */
export function ReaderFontChoices({
  value,
  onChange,
}: {
  value: EpubFontFace;
  onChange: (value: EpubFontFace) => void;
}) {
  return (
    <div role="group" aria-label="Book font" className="grid grid-cols-2 gap-1.5">
      {READER_FONT_FACE_PRESETS.map((option, index) => {
        const selected = option.value === value;
        const preview = PREVIEW[option.value];
        const last = index === READER_FONT_FACE_PRESETS.length - 1;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            data-font-choice={option.value}
            onClick={() => onChange(option.value)}
            style={preview.style}
            className={cn(
              "inline-flex h-11 items-center justify-center rounded-r5-md px-3 text-[15px] leading-none whitespace-nowrap transition-colors duration-150 focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
              preview.className,
              last && READER_FONT_FACE_PRESETS.length % 2 === 1 && "col-span-2",
              selected
                ? SELECTED_CONTROL
                : "bg-r5-muted text-r5-fg hover:bg-r5-border",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
