import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/og-image";

export const alt = "Readshelf features";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Everything Readshelf does.",
    accentLine: "For the books you own.",
    caption: "Reading, highlights, export and goals.",
  });
}
