"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useSession } from "@/lib/auth-client";

export function LandingHeaderActions() {
  const { data: session } = useSession();

  if (session?.user) {
    return (
      <Link
        href="/library"
        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-[14px] font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span>Go to library</span>
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    );
  }

  return (
    <>
      <Link
        href="/sign-in"
        className="inline-flex h-10 items-center rounded-full px-3.5 text-[14px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:px-4"
      >
        Sign in
      </Link>
      <Link
        href="/sign-up"
        className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-[14px] font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span>Start your shelf</span>
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </>
  );
}

export function LandingPrimaryCta({ variant }: { variant: "hero" | "banner" }) {
  const { data: session } = useSession();
  const signedIn = Boolean(session?.user);
  const href = signedIn ? "/library" : "/sign-up";
  const label = signedIn ? "Go to library" : "Start your shelf";

  const className =
    variant === "banner"
      ? "inline-flex h-12 items-center gap-2 rounded-full bg-[#eff0f3] px-6 text-[15px] font-medium text-[#0d0d0d] transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[#f0944f] focus-visible:outline-none"
      : "inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-[15px] font-medium text-primary-foreground transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

  return (
    <Link href={href} className={className}>
      <span>{label}</span>
      <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  );
}
