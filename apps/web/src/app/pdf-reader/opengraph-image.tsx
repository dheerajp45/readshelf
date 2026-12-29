import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/og-image";

export const alt = "Readshelf online PDF reader";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Read PDF books online.",
    accentLine: "And keep your page.",
    caption: "Thumbnails, search, zoom and notes.",
  });
}
