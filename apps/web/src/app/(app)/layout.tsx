import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell/app-shell";

/** Signed-in app pages stay out of search results (D104). */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <AppShell>{children}</AppShell>;
}
