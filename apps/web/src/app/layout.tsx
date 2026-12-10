import type { Metadata, Viewport } from "next";
import { Literata, Source_Sans_3 } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { Providers } from "@/components/providers";
import "./globals.css";

// Literata was designed for long-form reading on screens — used for headings and book titles.
const serif = Literata({
  variable: "--font-serif",
  subsets: ["latin"],
  display: "swap",
});

// Source Sans 3 — quiet, readable UI text.
const sans = Source_Sans_3({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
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
    <html lang="en" className={`${serif.variable} ${sans.variable} h-full`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <Providers>{children}</Providers>
        <Analytics />
      </body>
    </html>
  );
}
