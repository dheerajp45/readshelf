import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeView } from "@/components/home/home-view";

export const instant = false;

export const metadata: Metadata = { title: "Home" };

export default function HomePage() {
  return (
    <Suspense>
      <HomeView />
    </Suspense>
  );
}
