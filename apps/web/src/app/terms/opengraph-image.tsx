import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/og-image";

export const alt = "Readshelf terms of use";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Terms of use.",
    accentLine: "Plainly written.",
    caption: "The rules for using Readshelf.",
  });
}
