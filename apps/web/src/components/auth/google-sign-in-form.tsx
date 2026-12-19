"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BookOpen, Loader2 } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { safeAuthNext } from "@/lib/auth-navigation";

const linkClass =
  "rounded-xs underline underline-offset-[4px] decoration-foreground/30 hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none";

const fieldClass =
  "border-foreground/20 bg-background text-foreground h-11 rounded-md border px-3 text-base focus-visible:ring-foreground focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-2";

/**
 * Sign-in / sign-up for email+password and Google (D106 / D109).
 * Email signup keeps the page terms checkbox. Google signup opens a consent
 * dialog when the page checkbox is unchecked (D109).
 */
export function GoogleSignInForm({ createAccount = false }: { createAccount?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeAuthNext(params.get("next"));
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<"email" | "google" | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [dialogAgreed, setDialogAgreed] = useState(false);
  const dialogCheckboxId = useId();
  const route = createAccount ? "/sign-up" : "/sign-in";
  const otherRoute = createAccount ? "/sign-in" : "/sign-up";
  const callbackError = params.get("error");
  const visibleError = error ?? (callbackError ? authErrorMessage({ code: callbackError }) : null);
  const emailBlocked = pending !== null || (createAccount && !agreed);
  const googleBlocked = pending !== null;

  async function onEmailSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    if (createAccount && !agreed) {
      setError("Please agree to the terms to create an account.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "")
      .trim()
      .toLowerCase();
    const password = String(form.get("password") ?? "");
    const name = String(form.get("name") ?? "").trim();
    setPending("email");
    setError(null);
    try {
      if (createAccount) {
        const result = await authClient.signUp.email(
          {
            email,
            password,
            name: name || email.split("@")[0] || "Reader",
            callbackURL: next,
          },
          {
            headers: { "x-terms-accepted": "true" },
          },
        );
        if (result.error) {
          setError(authErrorMessage(result.error));
          setPending(null);
          return;
        }
      } else {
        const result = await authClient.signIn.email({
          email,
          password,
          callbackURL: next,
        });
        if (result.error) {
          setError(authErrorMessage(result.error));
          setPending(null);
          return;
        }
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError("Couldn't reach sign-in. Check your connection and try again.");
      setPending(null);
    }
  }

  async function startGoogleOAuth() {
    if (pending) {
      return;
    }
    setPending("google");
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
        setPending(null);
        setConsentOpen(false);
      }
    } catch {
      setError("Couldn't reach Google sign-in. Check your connection and try again.");
      setPending(null);
      setConsentOpen(false);
    }
  }

  async function onGoogleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    if (createAccount && !agreed) {
      setDialogAgreed(false);
      setConsentOpen(true);
      return;
    }
    await startGoogleOAuth();
  }

  function closeConsentDialog() {
    if (pending === "google") {
      return;
    }
    setConsentOpen(false);
    setDialogAgreed(false);
  }

  async function agreeAndContinue() {
    if (!dialogAgreed || pending) {
      return;
    }
    setAgreed(true);
    await startGoogleOAuth();
  }

  return (
    <div className={`auth-formContent text-left`}>
      <div className="border-border flex items-center gap-3 border-b pb-4">
        <span className="bg-foreground text-background inline-flex size-6 items-center justify-center rounded-md">
          <BookOpen className="size-4" aria-hidden="true" />
        </span>
        <p className="text-foreground text-base font-medium tracking-[-0.01em]">Readshelf</p>
      </div>

      <h1 className="text-foreground mt-8 font-sans text-[28px] leading-[1.14] font-medium tracking-[-0.02em] lg:text-[32px]">
        {createAccount ? "Start your shelf" : "Open your shelf"}
      </h1>
      <p className="text-muted-foreground mt-2 text-base leading-[1.5]">
        {createAccount
          ? "A home for your books and the notes you keep."
          : "Pick up where you left off."}
      </p>

      <form onSubmit={onEmailSubmit} className="mt-6 grid gap-3">
        {createAccount ? (
          <div className="grid gap-1.5">
            <Label htmlFor="auth-name" className="text-foreground text-sm font-normal">
              Name
            </Label>
            <Input
              id="auth-name"
              name="name"
              type="text"
              autoComplete="name"
              maxLength={80}
              disabled={pending !== null}
              className={fieldClass}
            />
          </div>
        ) : null}
        <div className="grid gap-1.5">
          <Label htmlFor="auth-email" className="text-foreground text-sm font-normal">
            Email
          </Label>
          <Input
            id="auth-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            disabled={pending !== null}
            className={fieldClass}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="auth-password" className="text-foreground text-sm font-normal">
            Password
          </Label>
          <Input
            id="auth-password"
            name="password"
            type="password"
            autoComplete={createAccount ? "new-password" : "current-password"}
            required
            minLength={8}
            maxLength={128}
            disabled={pending !== null}
            className={fieldClass}
          />
        </div>

        {createAccount ? (
          <div className="mt-1 flex items-start gap-3">
            <Checkbox
              id="terms"
              checked={agreed}
              onCheckedChange={(value) => {
                setAgreed(value === true);
                if (value === true) {
                  setError(null);
                }
              }}
              disabled={pending !== null}
              className={`auth-consentCheckbox focus-visible:ring-foreground focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-2`}
            />
            <Label
              htmlFor="terms"
              className="text-foreground block cursor-pointer text-sm leading-[1.55] font-normal"
            >
              I&apos;ll only upload files I have the right to store. I agree to the{" "}
              <Link href="/terms" target="_blank" className={linkClass}>
                terms
              </Link>{" "}
              and have read the{" "}
              <Link href="/privacy" target="_blank" className={linkClass}>
                privacy notice
              </Link>
              .
            </Label>
          </div>
        ) : null}

        <button
          type="submit"
          disabled={emailBlocked}
          aria-busy={pending === "email" || undefined}
          className={[
            "bg-foreground text-background mt-1 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md px-4 py-3 text-base font-medium transition-colors",
            "enabled:hover:bg-foreground/90",
            "focus-visible:ring-foreground focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
            "disabled:cursor-not-allowed disabled:opacity-50",
          ].join(" ")}
        >
          {pending === "email" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          <span aria-live="polite">
            {pending === "email"
              ? createAccount
                ? "Creating account…"
                : "Signing in…"
              : createAccount
                ? "Create account"
                : "Sign in"}
          </span>
        </button>
      </form>

      <div className="text-muted-foreground my-5 flex items-center gap-3 text-sm" aria-hidden="true">
        <span className="bg-border h-px flex-1" />
        <span>or</span>
        <span className="bg-border h-px flex-1" />
      </div>

      <form onSubmit={onGoogleSubmit}>
        <button
          type="submit"
          disabled={googleBlocked}
          aria-busy={pending === "google" || undefined}
          className={[
            "border-foreground/25 inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-md border px-4 py-3 text-base font-medium transition-colors",
            "bg-background text-foreground",
            "enabled:hover:border-foreground/50 enabled:hover:bg-foreground/5",
            "focus-visible:ring-foreground focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
            "disabled:bg-foreground/5 disabled:cursor-not-allowed disabled:opacity-50",
          ].join(" ")}
        >
          {pending === "google" ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <GoogleMark />
          )}
          <span aria-live="polite">
            {pending === "google" ? "Opening Google…" : "Continue with Google"}
          </span>
        </button>
      </form>

      {visibleError ? (
        <p role="alert" className="text-destructive mt-4 text-[15px] leading-[1.5]">
          {visibleError}
        </p>
      ) : null}

      <p className="border-border text-muted-foreground mt-6 border-t pt-4 text-sm">
        {createAccount ? "Already have an account? " : "New here? "}
        <Link
          href={`${otherRoute}?next=${encodeURIComponent(next)}`}
          className={`${linkClass} text-foreground inline-flex min-h-11 items-center font-medium`}
        >
          {createAccount ? "Sign in" : "Create an account"}
        </Link>
      </p>

      <div className="text-muted-foreground mt-auto flex items-center gap-6 pt-8 text-sm">
        <Link href="/terms" className={`${linkClass} inline-flex min-h-11 items-center`}>
          Terms
        </Link>
        <Link href="/privacy" className={`${linkClass} inline-flex min-h-11 items-center`}>
          Privacy
        </Link>
      </div>

      <Dialog
        open={consentOpen}
        onOpenChange={(open) => {
          if (!open) {
            closeConsentDialog();
          }
        }}
      >
        <DialogContent
          className="auth-consentDialog sm:max-w-md"
          showCloseButton={pending !== "google"}
          onEscapeKeyDown={(event) => {
            if (pending === "google") {
              event.preventDefault();
            }
          }}
          onPointerDownOutside={(event) => {
            if (pending === "google") {
              event.preventDefault();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>Before you continue</DialogTitle>
            <DialogDescription>
              Google will create your Readshelf account. Confirm you may store the files you upload.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-3 py-1">
            <Checkbox
              id={dialogCheckboxId}
              checked={dialogAgreed}
              onCheckedChange={(value) => setDialogAgreed(value === true)}
              disabled={pending !== null}
              className={`auth-consentCheckbox focus-visible:ring-foreground focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-2`}
            />
            <Label
              htmlFor={dialogCheckboxId}
              className="text-foreground block cursor-pointer text-sm leading-[1.55] font-normal"
            >
              I&apos;ll only upload files I have the right to store. I agree to the{" "}
              <Link href="/terms" target="_blank" className={linkClass}>
                terms
              </Link>{" "}
              and have read the{" "}
              <Link href="/privacy" target="_blank" className={linkClass}>
                privacy notice
              </Link>
              .
            </Label>
          </div>
          <DialogFooter className="gap-2 sm:justify-end">
            <button
              type="button"
              onClick={closeConsentDialog}
              disabled={pending === "google"}
              className={[
                "border-foreground/25 inline-flex min-h-11 items-center justify-center rounded-md border px-4 text-[15px] font-medium",
                "bg-background text-foreground enabled:hover:bg-foreground/5",
                "focus-visible:ring-foreground focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
                "disabled:cursor-not-allowed disabled:opacity-50",
              ].join(" ")}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void agreeAndContinue()}
              disabled={!dialogAgreed || pending !== null}
              aria-busy={pending === "google" || undefined}
              className={[
                "bg-foreground text-background inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-[15px] font-medium",
                "enabled:hover:bg-foreground/90",
                "focus-visible:ring-foreground focus-visible:ring-offset-background focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
                "disabled:cursor-not-allowed disabled:opacity-50",
              ].join(" ")}
            >
              {pending === "google" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : null}
              Agree and continue
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Google brand mark from the owner's supplied sign-in reference. */
function GoogleMark() {
  return (
    <svg className="size-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}
