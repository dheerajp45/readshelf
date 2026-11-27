import { cn } from "@/lib/utils";
import { hashToIndex } from "@/lib/format";

const CLOTH = [
  "bg-cover-1",
  "bg-cover-2",
  "bg-cover-3",
  "bg-cover-4",
  "bg-cover-5",
  "bg-cover-6",
] as const;

type Props = {
  seed: string;
  title: string;
  author?: string | null;
  format?: "pdf" | "epub";
  size?: "sm" | "md";
  className?: string;
};

/**
 * Typographic cover — the library's one "rich moment" (ui-design skill).
 * Flat book-cloth color picked from the id, a printed spine line, title in the reading serif.
 * No images, gradients, or shadows: books look like books.
 */
/**
 * Title size in container units (cqi = 1% of the cover's width), chosen so the title's longest word fits
 * on one line: the text area is ~75% of the cover and Literata (medium) averages ~0.66em per character.
 * Browsers can't be trusted to hyphenate, so we size the type instead of chopping words. Below the
 * readable minimum a very long word may still wrap — the full title is always shown under the cover.
 */
function titleFontSize(title: string, size: "sm" | "md"): string {
  const longestWord = Math.max(1, ...title.split(/\s+/).map((word) => Array.from(word).length));
  const fit = 75 / (longestWord * 0.66);
  const cqi = Math.min(size === "sm" ? 14 : 9.5, fit);
  return `max(${size === "sm" ? 10 : 12}px, ${cqi.toFixed(2)}cqi)`;
}

export function BookCover({ seed, title, author, format, size = "md", className }: Props) {
  const cloth = CLOTH[hashToIndex(seed, CLOTH.length)];

  return (
    <div
      className={cn(
        "@container relative isolate flex aspect-[2/3] w-full flex-col overflow-hidden rounded-[3px] text-cover-ink",
        cloth,
        className,
      )}
    >
      {/* spine hinge */}
      <span aria-hidden className="absolute inset-y-0 left-[7%] w-px bg-black/20" />
      <span aria-hidden className="absolute inset-y-0 left-[calc(7%+1px)] w-px bg-white/10" />

      <div className={cn("flex flex-1 flex-col pl-[16%] pr-[9%]", size === "sm" ? "pt-[14%]" : "pt-[16%]")}>
        <p
          className={cn(
            // break-words only as a last resort for absurdly long words; normal titles fit via titleFontSize
            "font-serif leading-[1.15] font-medium text-balance hyphens-auto break-words",
            size === "sm" ? "line-clamp-4" : "line-clamp-5",
          )}
          style={{ fontSize: titleFontSize(title, size) }}
        >
          {title}
        </p>
        {author ? (
          <p
            className={cn(
              "mt-2 line-clamp-2 leading-snug text-cover-ink/75",
              size === "sm" ? "text-[10px]" : "text-xs",
            )}
          >
            {author}
          </p>
        ) : null}
      </div>

      {format ? (
        <p className={cn("pb-[8%] pl-[16%] text-cover-ink/60", size === "sm" ? "text-[9px]" : "text-[10px]")}>
          {format === "pdf" ? "PDF" : "EPUB"}
        </p>
      ) : null}
    </div>
  );
}
