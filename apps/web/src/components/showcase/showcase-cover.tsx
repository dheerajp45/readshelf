import { hashToIndex } from "@/lib/format";

/**
 * Neutral typographic cover for the public shelf (D095).
 *
 * Four calm paper/stone/slate/linen surfaces instead of the library's cloth colours: a public
 * page should read as a shelf, not as a dashboard of coloured tiles. The tone is derived from
 * the book id, so a cover never changes when another book is added or hidden.
 *
 * Decorative by design — the title, author, and progress are also rendered as real text below,
 * so the cover is hidden from assistive tech and avoids a double reading.
 */
const TONES = ["paper", "stone", "slate", "linen"] as const;

type Props = {
  seed: string;
  title: string;
  author: string | null;
  format: "pdf" | "epub";
  finished: boolean;
};

export function ShowcaseCover({ seed, title, author, format, finished }: Props) {
  const tone = TONES[hashToIndex(seed, TONES.length)];

  return (
    <div className="showcase-cover" data-tone={tone} aria-hidden="true">
      {finished ? <span className="showcase-ribbon" /> : null}
      <div className="min-w-0">
        <span className="showcase-cover-rule" />
        <p className="showcase-cover-title font-serif">{title}</p>
      </div>
      <div className="min-w-0">
        <p className="showcase-cover-author">{author || "Unknown author"}</p>
        <span className="showcase-cover-format font-mono">
          {format === "pdf" ? "PDF" : "EPUB"}
        </span>
      </div>
    </div>
  );
}
