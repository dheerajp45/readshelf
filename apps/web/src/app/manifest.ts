import type { MetadataRoute } from "next";

/** Installable PWA shell (D054) — no offline book file cache. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Readshelf",
    short_name: "Readshelf",
    description: "Your private PDF and EPUB library — read in the browser and keep your place.",
    start_url: "/library",
    scope: "/",
    display: "standalone",
    background_color: "#f8f5ef",
    theme_color: "#f8f5ef",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
