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
    default: "Readshelf — your private PDF and EPUB library",
    template: "%s · Readshelf",
  },
  description:
    "Upload the PDFs and EPUBs you own, read them in the browser, and keep your place across devices.",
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
    { media: "(prefers-color-scheme: light)", color: "#f8f5ef" },
    { media: "(prefers-color-scheme: dark)", color: "#1f1c19" },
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
