import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/og-image";

export const alt = "Sign in to Readshelf";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Open your shelf.",
    accentLine: "Pick up where you left off.",
    caption: "Sign in with email or Google.",
  });
}
