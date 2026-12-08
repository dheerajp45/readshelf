"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, MailCheck } from "lucide-react";
import { Field, FormError, PageTitle } from "@/components/form";
import { Button } from "@/components/ui/button";
import { authClient, authErrorMessage } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {return;}
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setPending(true);
    setError(null);

    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setPending(false);
    if (error) {
      setError(authErrorMessage(error));
      return;
    }
    // Same answer whether or not the account exists — don't reveal who has an account
    setSentTo(email);
  }

  if (sentTo) {
    return (
      <>
        <MailCheck className="mb-5 size-6 text-primary" />
        <PageTitle
          title="Check your email"
          description={
            <>
              If an account exists for <span className="text-foreground">{sentTo}</span>, a link to choose a new
              password is on its way. It works for one hour.
            </>
          }
        />
        <Link href="/sign-in" className="text-sm text-primary hover:underline">
          Back to sign in
        </Link>
      </>
    );
  }

  return (
    <>
      <PageTitle title="Reset your password" description="We'll email you a link to choose a new one." />
      <form onSubmit={onSubmit} className="grid gap-5">
        <Field id="email" name="email" type="email" label="Email" autoComplete="email" required autoFocus />
        <FormError message={error} />
        <Button type="submit" className="h-9" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Send reset link
        </Button>
      </form>
      <p className="mt-8 text-sm text-muted-foreground">
        Remembered it?{" "}
        <Link href="/sign-in" className="text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
