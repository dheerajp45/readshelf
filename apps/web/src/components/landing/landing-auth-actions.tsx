"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/auth-client";

export function LandingHeaderActions() {
  const { data: session } = useSession();

  if (session?.user) {
    return (
      <Button variant="secondary" size="md" asChild>
        <Link href="/library">Go to library</Link>
      </Button>
    );
  }

  return (
    <>
      <Button variant="ghost" size="md" asChild>
        <Link href="/sign-in">Sign in</Link>
      </Button>
      <Button variant="secondary" size="md" asChild>
        <Link href="/sign-up">Start your shelf</Link>
      </Button>
    </>
  );
}

export function LandingPrimaryCta({ className }: { className?: string }) {
  const { data: session } = useSession();
  const signedIn = Boolean(session?.user);

  return (
    <Button variant="primary" size="lg" className={className} asChild>
      <Link href={signedIn ? "/library" : "/sign-up"}>
        {signedIn ? "Go to library" : "Start your shelf"}
      </Link>
    </Button>
  );
}

export function LandingClosingSignInNote() {
  const { data: session } = useSession();
  if (session?.user) {
    return null;
  }

  return (
    <p className="mt-5 text-[14px] text-r5-fg-muted">
      Already have an account?{" "}
      <Link
        href="/sign-in"
        className="inline-flex min-h-11 items-center rounded-r5-sm font-medium text-r5-accent underline-offset-4 hover:underline focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none sm:min-h-0"
      >
        Sign in
      </Link>
    </p>
  );
}
