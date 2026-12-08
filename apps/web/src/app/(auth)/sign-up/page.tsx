"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Field, FormError, PageTitle } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { authClient, authErrorMessage } from "@/lib/auth-client";

export default function SignUpPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [agreed, setAgreed] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {return;}
    if (!agreed) {
      setError("Please agree to the terms to create an account.");
      return;
    }
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    const { error } = await authClient.signUp.email({
      name: String(form.get("name")).trim(),
      email: String(form.get("email")).trim(),
      password: String(form.get("password")),
      // Where the email confirmation link lands (D041 soft gate)
      callbackURL: "/library?verified=1",
    });

    if (error) {
      setError(authErrorMessage(error));
      setPending(false);
      return;
    }
    router.replace("/library?welcome=1");
    router.refresh();
  }

  return (
    <>
      <PageTitle
        title="Start your Readshelf"
        description="Your books stay private to you."
      />
      <form onSubmit={onSubmit} className="grid gap-5">
        <Field id="name" name="name" label="Name" autoComplete="name" required maxLength={80} autoFocus />
        <Field id="email" name="email" type="email" label="Email" autoComplete="email" required />
        <Field
          id="password"
          name="password"
          type="password"
          label="Password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          required
          hint="At least 8 characters."
        />

        <div className="flex items-start gap-2.5">
          <Checkbox
            id="terms"
            checked={agreed}
            onCheckedChange={(value) => setAgreed(value === true)}
            className="mt-0.5"
          />
          {/* `block`: shadcn's Label is a flex row, which would split this sentence around the link */}
          <Label htmlFor="terms" className="block text-sm leading-snug font-normal text-muted-foreground">
            I&apos;ll only upload files I have the right to store. If a rights owner reports a file and the
            complaint looks valid, Readshelf may remove it and email me at this address. I agree to the{" "}
            <Link href="/terms" target="_blank" className="text-primary hover:underline">
              terms
            </Link>
            .
          </Label>
        </div>

        <FormError message={error} />
        <Button type="submit" className="h-9" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Create account
        </Button>
      </form>
      <p className="mt-8 text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/sign-in" className="text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
