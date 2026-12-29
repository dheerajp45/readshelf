import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/** Shared look for every page's link preview (D130): paper ground, ink-blue open book, ribbon. */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

const PAPER = "#f6f6f3";
const SURFACE = "#ffffff";
const INK = "#17171a";
const MUTED = "#696970";
const BORDER = "#e4e4df";
const ACCENT = "#3451d1";
const ACCENT_DEEP = "#2a40a6";
const LINE = "#e9e9e4";
const RIBBON_CLIP = "polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)";

// Satori reads woff/ttf, not woff2 (src/app/fonts/og, SIL OFL like the site fonts).
const fontDir = join(process.cwd(), "src/app/fonts/og");
const fonts = Promise.all([
  readFile(join(fontDir, "geist-latin-400-normal.woff")),
  readFile(join(fontDir, "geist-latin-600-normal.woff")),
  readFile(join(fontDir, "literata-latin-400-italic.woff")),
]);

/** The wordmark badge: lucide LibraryBig in white on the accent square. */
function Mark() {
  return (
    <div
      style={{
        width: 52,
        height: 52,
        borderRadius: 12,
        background: ACCENT,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <svg
        width="30"
        height="30"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#ffffff"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect width="8" height="18" x="3" y="3" rx="1" />
        <path d="M7 3v18" />
        <path d="M20.4 18.9c.2.5-.1 1.1-.6 1.3l-1.9.7c-.5.2-1.1-.1-1.3-.6L11.1 5.1c-.2-.5.1-1.1.6-1.3l1.9-.7c.5-.2 1.1.1 1.3.6Z" />
      </svg>
    </div>
  );
}

/** A page of the open book: grey text lines, the first one short like a heading. */
function Page({ side }: { side: "left" | "right" }) {
  const widths =
    side === "left" ? [62, 92, 88, 94, 70, 90, 84, 58] : [48, 90, 94, 86, 92, 66, 88, 80];
  return (
    <div
      style={{
        width: 210,
        height: 300,
        background: SURFACE,
        border: `1px solid ${BORDER}`,
        borderRadius: side === "left" ? "6px 0 0 6px" : "0 6px 6px 0",
        display: "flex",
        flexDirection: "column",
        gap: 14,
        padding: "34px 26px",
      }}
    >
      {widths.map((width, index) => (
        <div
          key={index}
          style={{
            width: `${width}%`,
            height: index === 0 ? 12 : 8,
            borderRadius: 4,
            background: index === 0 ? "#cfcfc8" : LINE,
            marginBottom: index === 0 ? 8 : 0,
          }}
        />
      ))}
      {side === "right" ? (
        // A highlighted line, like the reader's yellow highlight.
        <div
          style={{
            width: "76%",
            height: 8,
            borderRadius: 4,
            background: "#f2d46b",
          }}
        />
      ) : null}
    </div>
  );
}

function OpenBook() {
  return (
    <div style={{ position: "relative", display: "flex", width: 460, height: 360 }}>
      {/* The cover behind the pages */}
      <div
        style={{
          position: "absolute",
          left: 10,
          top: 18,
          width: 440,
          height: 324,
          borderRadius: 10,
          background: ACCENT_DEEP,
        }}
      />
      <div style={{ position: "absolute", left: 20, top: 30, display: "flex" }}>
        <Page side="left" />
        <Page side="right" />
      </div>
      {/* Bookmark ribbon down the middle */}
      <div
        style={{
          position: "absolute",
          left: 218,
          top: 30,
          width: 24,
          height: 330,
          background: ACCENT,
          clipPath: RIBBON_CLIP,
        }}
      />
    </div>
  );
}

/** Render a 1200x630 preview with a page title (Geist) and an italic serif line (Literata). */
export async function renderOgImage({
  title,
  accentLine,
  caption,
}: {
  title: string;
  accentLine: string;
  caption: string;
}) {
  const [regular, semibold, serifItalic] = await fonts;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background: PAPER,
        padding: "64px 72px",
        fontFamily: "Geist",
        color: INK,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", width: 600, height: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Mark />
          <div style={{ fontSize: 34, fontWeight: 600, letterSpacing: "-0.01em" }}>Readshelf</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
          <div
            style={{
              fontSize: 66,
              fontWeight: 600,
              lineHeight: 1.06,
              letterSpacing: "-0.035em",
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontFamily: "Literata",
              fontStyle: "italic",
              fontSize: 60,
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              marginTop: 6,
            }}
          >
            {accentLine}
          </div>
          <div style={{ fontSize: 26, color: MUTED, marginTop: 26, lineHeight: 1.4 }}>
            {caption}
          </div>
        </div>
      </div>
      <OpenBook />
    </div>,
    {
      ...OG_SIZE,
      fonts: [
        { name: "Geist", data: regular, weight: 400, style: "normal" },
        { name: "Geist", data: semibold, weight: 600, style: "normal" },
        { name: "Literata", data: serifItalic, weight: 400, style: "italic" },
      ],
    },
  );
}
