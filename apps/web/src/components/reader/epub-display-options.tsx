"use client";

import type { ReactNode } from "react";
import {
  AlignLeft,
  AlignJustify,
  BookOpen,
  GalleryVertical,
  Minus,
  Moon,
  Plus,
  Sun,
  Type,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type {
  EpubAlign,
  EpubBookTheme,
  EpubFontFace,
  EpubReadMode,
} from "@/components/reader/epub-types";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: EpubReadMode;
  onModeChange: (mode: EpubReadMode) => void;
  bookTheme: EpubBookTheme;
  onBookThemeChange: (theme: EpubBookTheme) => void;
  fontFace: EpubFontFace;
  onFontFaceChange: (face: EpubFontFace) => void;
  fontPct: number;
  onFontPctChange: (pct: number) => void;
  lineHeightPct: number;
  onLineHeightPctChange: (pct: number) => void;
  letterSpacing: number;
  onLetterSpacingChange: (n: number) => void;
  align: EpubAlign;
  onAlignChange: (align: EpubAlign) => void;
  fontMin: number;
  fontMax: number;
  fontStep: number;
  lineMin: number;
  lineMax: number;
  lineStep: number;
  spacingMin: number;
  spacingMax: number;
  spacingStep: number;
};

function Stepper(props: {
  label: string;
  valueLabel: string;
  onDec: () => void;
  onInc: () => void;
  decDisabled?: boolean;
  incDisabled?: boolean;
  decIcon?: ReactNode;
  incIcon?: ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium">{props.label}</p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={`Decrease ${props.label}`}
          disabled={props.decDisabled}
          onClick={props.onDec}
        >
          {props.decIcon ?? <Minus />}
        </Button>
        <span className="min-w-14 flex-1 text-center text-sm tabular-nums text-muted-foreground">
          {props.valueLabel}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={`Increase ${props.label}`}
          disabled={props.incDisabled}
          onClick={props.onInc}
        >
          {props.incIcon ?? <Plus />}
        </Button>
      </div>
    </div>
  );
}

export function EpubDisplayOptions(props: Props) {
  const {
    open,
    onOpenChange,
    mode,
    onModeChange,
    bookTheme,
    onBookThemeChange,
    fontFace,
    onFontFaceChange,
    fontPct,
    onFontPctChange,
    lineHeightPct,
    onLineHeightPctChange,
    letterSpacing,
    onLetterSpacingChange,
    align,
    onAlignChange,
    fontMin,
    fontMax,
    fontStep,
    lineMin,
    lineMax,
    lineStep,
    spacingMin,
    spacingMax,
    spacingStep,
  } = props;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[min(90dvh,36rem)] gap-0 overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Display options</DialogTitle>
          <DialogDescription>
            Theme, type, and layout for this EPUB. Settings apply while you read.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 grid gap-5">
          <section className="grid gap-2">
            <p className="text-sm font-medium">Page theme</p>
            <div className="flex flex-wrap gap-1 rounded-md border p-1">
              {(
                [
                  ["light", "Light", <Sun key="s" />],
                  ["sepia", "Sepia", <span key="e" className="size-3.5 rounded-sm bg-[#c4a574]" />],
                  ["dark", "Dark", <Moon key="m" />],
                ] as const
              ).map(([id, label, icon]) => (
                <Button
                  key={id}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={cn("flex-1", bookTheme === id && "bg-secondary")}
                  aria-pressed={bookTheme === id}
                  onClick={() => onBookThemeChange(id)}
                >
                  {icon}
                  {label}
                </Button>
              ))}
            </div>
          </section>

          <section className="grid gap-2">
            <p className="text-sm font-medium">View</p>
            <div className="flex flex-wrap gap-1 rounded-md border p-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={cn("flex-1", mode === "scroll" && "bg-secondary")}
                aria-pressed={mode === "scroll"}
                onClick={() => onModeChange("scroll")}
              >
                <GalleryVertical />
                Flowing
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={cn("flex-1", mode === "pages" && "bg-secondary")}
                aria-pressed={mode === "pages"}
                onClick={() => onModeChange("pages")}
              >
                <BookOpen />
                Pages
              </Button>
            </div>
            <p className="text-[12px] text-muted-foreground">
              Flowing scrolls the current chapter. Pages flips one screen at a time. Use ‹ › for chapters.
            </p>
          </section>

          <section className="grid gap-2">
            <p className="text-sm font-medium">Font</p>
            <div className="flex flex-wrap gap-1 rounded-md border p-1">
              {(
                [
                  ["serif", "Serif"],
                  ["sans", "Sans"],
                  ["publisher", "Original"],
                ] as const
              ).map(([id, label]) => (
                <Button
                  key={id}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={cn("flex-1", fontFace === id && "bg-secondary")}
                  aria-pressed={fontFace === id}
                  style={{
                    fontFamily:
                      id === "serif"
                        ? "Georgia, serif"
                        : id === "sans"
                          ? "system-ui, sans-serif"
                          : undefined,
                  }}
                  onClick={() => onFontFaceChange(id)}
                >
                  {label}
                </Button>
              ))}
            </div>
          </section>

          <Stepper
            label="Font size"
            valueLabel={`${fontPct}%`}
            decDisabled={fontPct <= fontMin}
            incDisabled={fontPct >= fontMax}
            decIcon={<Type className="size-3.5" />}
            incIcon={<Type />}
            onDec={() => onFontPctChange(Math.max(fontMin, fontPct - fontStep))}
            onInc={() => onFontPctChange(Math.min(fontMax, fontPct + fontStep))}
          />

          <Stepper
            label="Line height"
            valueLabel={`${lineHeightPct}%`}
            decDisabled={lineHeightPct <= lineMin}
            incDisabled={lineHeightPct >= lineMax}
            onDec={() =>
              onLineHeightPctChange(Math.max(lineMin, lineHeightPct - lineStep))
            }
            onInc={() =>
              onLineHeightPctChange(Math.min(lineMax, lineHeightPct + lineStep))
            }
          />

          <Stepper
            label="Character spacing"
            valueLabel={String(letterSpacing)}
            decDisabled={letterSpacing <= spacingMin}
            incDisabled={letterSpacing >= spacingMax}
            onDec={() =>
              onLetterSpacingChange(Math.max(spacingMin, letterSpacing - spacingStep))
            }
            onInc={() =>
              onLetterSpacingChange(Math.min(spacingMax, letterSpacing + spacingStep))
            }
          />

          <section className="grid gap-2">
            <p className="text-sm font-medium">Align</p>
            <div className="flex gap-1 rounded-md border p-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={cn("flex-1", align === "left" && "bg-secondary")}
                aria-pressed={align === "left"}
                onClick={() => onAlignChange("left")}
              >
                <AlignLeft />
                Left
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className={cn("flex-1", align === "justify" && "bg-secondary")}
                aria-pressed={align === "justify"}
                onClick={() => onAlignChange("justify")}
              >
                <AlignJustify />
                Justify
              </Button>
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
