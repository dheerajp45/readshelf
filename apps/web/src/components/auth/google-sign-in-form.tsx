"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { FormError, PageTitle } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { safeAuthNext } from "@/lib/auth-navigation";

export function GoogleSignInForm({ createAccount = false }: { createAccount?: boolean }) {
  const params = useSearchParams();
  const next = safeAuthNext(params.get("next"));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const route = createAccount ? "/sign-up" : "/sign-in";
  const otherRoute = createAccount ? "/sign-in" : "/sign-up";
  const callbackError = params.get("error");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    if (createAccount && !agreed) {
      setError("Please agree to the terms to create an account.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: next,
        errorCallbackURL: `${route}?next=${encodeURIComponent(next)}`,
        requestSignUp: createAccount,
        ...(createAccount ? { additionalData: { termsAccepted: true } } : {}),
      });
      if (result.error) {
        setError(authErrorMessage(result.error));
        setPending(false);
        return;
      }
    } catch {
      setError("Couldn't reach Google sign-in. Check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <>
      <PageTitle
        title={createAccount ? "Start your Readshelf" : "Sign in"}
        description={
          createAccount ? "Your books stay private to you." : "Pick up where you left off."
        }
      />
      <form onSubmit={onSubmit} className="grid gap-5">
        <p className="text-muted-foreground text-sm">Use your Google account to continue.</p>
        {createAccount ? (
          <div className="flex items-start gap-2.5">
            <Checkbox
              id="terms"
              checked={agreed}
              onCheckedChange={(value) => setAgreed(value === true)}
              className="mt-0.5"
            />
            <Label
              htmlFor="terms"
              className="text-muted-foreground block text-sm leading-snug font-normal"
            >
              I&apos;ll only upload files I have the right to store. I agree to the{" "}
              <Link href="/terms" target="_blank" className="text-primary hover:underline">
                terms
              </Link>{" "}
              and have read the{" "}
              <Link href="/privacy" target="_blank" className="text-primary hover:underline">
                privacy notice
              </Link>
              .
            </Label>
          </div>
        ) : null}
        <FormError
          message={error ?? (callbackError ? authErrorMessage({ code: callbackError }) : null)}
        />
        <Button type="submit" className="h-9" disabled={pending || (createAccount && !agreed)}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          {pending ? "Opening Google…" : "Continue with Google"}
        </Button>
      </form>
      <p className="text-muted-foreground mt-8 text-sm">
        {createAccount ? "Already have an account? " : "New here? "}
        <Link
          href={`${otherRoute}?next=${encodeURIComponent(next)}`}
          className="text-primary hover:underline"
        >
          {createAccount ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </>
  );
}
