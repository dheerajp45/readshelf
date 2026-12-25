import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Literata } from "next/font/google";
import localFont from "next/font/local";
import { Analytics } from "@vercel/analytics/next";
import { Providers } from "@/components/providers";
import { siteUrl } from "@/lib/site";
import "./globals.css";

// Geist — all interface text (Round 5 tokens).
const sans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

// Geist Mono — page numbers, running heads, keyboard hints, webhook secrets.
const mono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

// Literata — typographic covers and editorial headings. The interface only uses these three faces,
// so they are cut to Latin and one weight each (optical size kept). Nothing is preloaded: most pages
// need one face or none, and the browser fetches a face when text uses it.
const serifLatin = localFont({
  variable: "--font-literata-latin",
  src: [
    { path: "./fonts/literata-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./fonts/literata-latin-500.woff2", weight: "500", style: "normal" },
    { path: "./fonts/literata-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
  adjustFontFallback: false,
  preload: false,
  display: "swap",
});

// The full family, by name: book text in the reader (any weight) and titles in other scripts.
const serif = Literata({
  variable: "--font-literata",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  preload: false,
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: "Readshelf",
  title: {
    default: "Readshelf — Your books, wherever you read",
    template: "%s · Readshelf",
  },
  description:
    "Keep your books, notes, and reading progress together. Read on your devices and pick up where you left off.",
  appleWebApp: {
    title: "Readshelf",
    statusBarStyle: "default",
  },
  icons: {
    icon: ["/icons/icon-192.png", "/icons/icon-512.png"],
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eff0f3" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0d0d" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${mono.variable} ${serifLatin.variable} ${serif.variable} h-full`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
        <Analytics />
      </body>
    </html>
  );
}
