import { hashToIndex } from "@/lib/format";

/**
 * Purely typographic cover for the public shelf (D095).
 * Never fetches private cover URLs; uses the Round 5 tinted cover palette derived from book id.
 * Decorative — title, author, and progress are rendered as real text below.
 */
const COVER_TINTS = ["tint-blue", "tint-green", "tint-yellow", "tint-pink"] as const;

type Props = {
  seed: string;
  title: string;
  author: string | null;
  format: "pdf" | "epub";
  finished: boolean;
};

export function ShowcaseCover({ seed, title, author, format, finished }: Props) {
  const tone = COVER_TINTS[hashToIndex(seed, COVER_TINTS.length)];

  return (
    <div className="showcase-cover" data-tone={tone} aria-hidden="true">
      {finished ? <span className="showcase-ribbon" /> : null}
      <div className="showcase-cover-inner">
        <p className="showcase-cover-title font-serif">{title}</p>
        <div className="min-w-0">
          <p className="showcase-cover-author">{author || "Unknown author"}</p>
          <span className="showcase-cover-format font-mono">
            {format === "pdf" ? "PDF" : "EPUB"}
          </span>
        </div>
      </div>
    </div>
  );
}
