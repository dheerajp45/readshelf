"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field, FormError, PageTitle } from "@/components/form";
import { Button } from "@/components/ui/button";
import { authClient, authErrorMessage } from "@/lib/auth-client";

export function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const linkError = params.get("error");

  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!token || linkError) {
    return (
      <>
        <PageTitle
          title="This link doesn't work anymore"
          description="Reset links expire after an hour and can be used once."
        />
        <Button asChild className="h-9">
          <Link href="/forgot-password">Send a new link</Link>
        </Button>
      </>
    );
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !token) {return;}
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password"));
    if (password !== String(form.get("confirm"))) {
      setError("The two passwords don't match.");
      return;
    }
    setPending(true);
    setError(null);

    const { error } = await authClient.resetPassword({ newPassword: password, token });
    if (error) {
      setError(authErrorMessage(error));
      setPending(false);
      return;
    }
    toast.success("Password changed. Sign in with your new password.");
    router.replace("/sign-in");
  }

  return (
    <>
      <PageTitle
        title="Choose a new password"
        description="You'll be signed out on your other devices."
      />
      <form onSubmit={onSubmit} className="grid gap-5">
        <Field
          id="password"
          name="password"
          type="password"
          label="New password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          required
          autoFocus
          hint="At least 8 characters."
        />
        <Field
          id="confirm"
          name="confirm"
          type="password"
          label="Repeat new password"
          autoComplete="new-password"
          required
        />
        <FormError message={error} />
        <Button type="submit" className="h-9" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Save new password
        </Button>
      </form>
    </>
  );
}
