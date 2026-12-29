import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/og-image";

export const alt = "Report content on Readshelf";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Report content.",
    accentLine: "Copyright or abuse.",
    caption: "How to tell us about a problem.",
  });
}
