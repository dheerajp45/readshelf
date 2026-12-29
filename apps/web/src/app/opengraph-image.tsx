import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/og-image";

export const alt = "Readshelf: your books, wherever you read";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Your books.",
    accentLine: "Wherever you read.",
    caption: "Your PDFs and EPUBs, on every device.",
  });
}
