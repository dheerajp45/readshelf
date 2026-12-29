import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/og-image";

export const alt = "Readshelf online EPUB reader";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Read EPUB books online.",
    accentLine: "In your browser.",
    caption: "Your place and notes on every device.",
  });
}
