import { OG_CONTENT_TYPE, OG_SIZE, renderOgImage } from "@/lib/og-image";

export const alt = "Create a Readshelf account";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    title: "Start your shelf.",
    accentLine: "Your next chapter.",
    caption: "Create an account with email or Google.",
  });
}
