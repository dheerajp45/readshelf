import type { Metadata } from "next";
import { Suspense } from "react";
import { ReaderShell } from "@/components/reader/reader-shell";

export const instant = false;

export const metadata: Metadata = {
  title: "Reading",
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ id: string }> };

export default async function ReadPage({ params }: Props) {
  const { id } = await params;
  return (
    <Suspense>
      <ReaderShell bookId={id} />
    </Suspense>
  );
}
