import type { Metadata } from "next";
import { Suspense } from "react";
import { HighlightsView } from "@/components/highlights/highlights-view";

export const instant = false;

export const metadata: Metadata = {
  title: "Highlights",
  robots: { index: false, follow: false },
};

export default function HighlightsPage() {
  return (
    <Suspense>
      <HighlightsView />
    </Suspense>
  );
}
