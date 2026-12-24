"use client";

import { useId, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleAlert, LibraryBig, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { safeAuthNext } from "@/lib/auth-navigation";

const MOBILE_QUERY = "(max-width: 767px)";

function subscribeMobile(callback: () => void) {
  const mql = window.matchMedia(MOBILE_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getMobileSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getMobileServerSnapshot() {
  return false;
}

const inlineLinkClass =
  "rounded-r5-sm text-r5-accent underline decoration-r5-accent/40 underline-offset-4 transition-colors duration-150 hover:decoration-r5-accent focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none";

const footerLinkClass =
  "inline-flex min-h-11 items-center rounded-r5-sm underline decoration-r5-border-strong underline-offset-4 transition-colors duration-150 hover:text-r5-fg hover:decoration-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none";

/**
 * Sign-in / sign-up for email+password and Google (D106 / D109).
 * Email signup keeps the page terms checkbox. Google signup opens a consent
 * dialog (bottom sheet on mobile) when the page checkbox is unchecked (D109).
 */
export function GoogleSignInForm({ createAccount = false }: { createAccount?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeAuthNext(params.get("next"));
  const isMobile = useSyncExternalStore(
    subscribeMobile,
    getMobileSnapshot,
    getMobileServerSnapshot,
  );
  const [error, setError] = useState<string | null>(null);
  const [errorSource, setErrorSource] = useState<"email" | "google" | null>(null);
  const [pending, setPending] = useState<"email" | "google" | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [dialogAgreed, setDialogAgreed] = useState(false);
  const dialogCheckboxId = useId();
  const route = createAccount ? "/sign-up" : "/sign-in";
  const otherRoute = createAccount ? "/sign-in" : "/sign-up";
  const callbackError = params.get("error");
  const visibleError = error ?? (callbackError ? authErrorMessage({ code: callbackError }) : null);
  const visibleErrorSource = error ? errorSource : callbackError ? "google" : null;
  const emailBlocked = pending !== null || (createAccount && !agreed);
  const googleBlocked = pending !== null;

  async function onEmailSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    if (createAccount && !agreed) {
      setError("Please agree to the terms to create an account.");
      setErrorSource("email");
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
    setErrorSource(null);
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
          setErrorSource("email");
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
          setErrorSource("email");
          setPending(null);
          return;
        }
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError("Couldn't reach sign-in. Check your connection and try again.");
      setErrorSource("email");
      setPending(null);
    }
  }

  async function startGoogleOAuth() {
    if (pending) {
      return;
    }
    setPending("google");
    setError(null);
    setErrorSource(null);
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
        setErrorSource("google");
        setPending(null);
        setConsentOpen(false);
      }
    } catch {
      setError("Couldn't reach Google sign-in. Check your connection and try again.");
      setErrorSource("google");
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

  const consentCheckboxBlock = (
    <div className="flex items-start gap-3">
      <Checkbox
        id={dialogCheckboxId}
        checked={dialogAgreed}
        onCheckedChange={(value) => setDialogAgreed(value === true)}
        disabled={pending !== null}
        className="mt-0.5"
      />
      <Label
        htmlFor={dialogCheckboxId}
        className="block cursor-pointer text-[14px] leading-[1.55] font-normal text-r5-fg"
      >
        I&apos;ll only upload files I have the right to store. I agree to the{" "}
        <Link href="/terms" target="_blank" className={inlineLinkClass}>
          terms
        </Link>{" "}
        and have read the{" "}
        <Link href="/privacy" target="_blank" className={inlineLinkClass}>
          privacy notice
        </Link>
        .
      </Label>
    </div>
  );

  return (
    <div className="auth-formContent text-left">
      <div className="flex items-center gap-2.5 border-b border-r5-border pb-4">
        <span
          aria-hidden="true"
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-r5-sm bg-r5-accent text-r5-on-accent"
        >
          <LibraryBig className="size-3.5" strokeWidth={1.75} />
        </span>
        <p className="font-sans text-[15px] font-semibold tracking-[-0.01em] text-r5-fg">
          Readshelf
        </p>
      </div>

      <h1 className="mt-7 font-sans text-[28px] leading-[1.2] font-semibold tracking-[-0.025em] text-r5-fg">
        {createAccount ? "Start your shelf" : "Open your shelf"}
      </h1>
      <p className="mt-1.5 text-[15px] leading-[1.5] text-r5-fg-muted">
        {createAccount ? "A home for your books and notes." : "Pick up where you left off."}
      </p>

      <form onSubmit={onEmailSubmit} className={createAccount ? "mt-6 grid gap-3.5" : "mt-6 grid gap-4"}>
        {createAccount ? (
          <div className="grid gap-1.5">
            <Label htmlFor="auth-name" className="text-[13px] font-medium text-r5-fg">
              Name
            </Label>
            <Input
              id="auth-name"
              name="name"
              type="text"
              autoComplete="name"
              maxLength={80}
              inputSize="lg"
              disabled={pending !== null}
            />
          </div>
        ) : null}

        <div className="grid gap-1.5">
          <Label htmlFor="auth-email" className="text-[13px] font-medium text-r5-fg">
            Email
          </Label>
          <Input
            id="auth-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            inputSize="lg"
            disabled={pending !== null}
          />
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="auth-password" className="text-[13px] font-medium text-r5-fg">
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
            inputSize="lg"
            aria-describedby={createAccount ? "auth-password-hint" : undefined}
            disabled={pending !== null}
          />
          {createAccount ? (
            <p id="auth-password-hint" className="text-[13px] text-r5-fg-muted">
              At least 8 characters.
            </p>
          ) : null}
        </div>

        {createAccount ? (
          <div className="flex items-start gap-3 pt-0.5">
            <Checkbox
              id="terms"
              checked={agreed}
              onCheckedChange={(value) => {
                setAgreed(value === true);
                if (value === true) {
                  setError(null);
                  setErrorSource(null);
                }
              }}
              disabled={pending !== null}
              className="mt-0.5"
            />
            <Label
              htmlFor="terms"
              className="block cursor-pointer text-[14px] leading-[1.55] font-normal text-r5-fg"
            >
              I&apos;ll only upload files I have the right to store. I agree to the{" "}
              <Link href="/terms" target="_blank" className={inlineLinkClass}>
                terms
              </Link>{" "}
              and have read the{" "}
              <Link href="/privacy" target="_blank" className={inlineLinkClass}>
                privacy notice
              </Link>
              .
            </Label>
          </div>
        ) : null}

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="mt-1 w-full"
          disabled={emailBlocked}
          aria-busy={pending === "email" || undefined}
        >
          {pending === "email" ? (
            <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
          ) : null}
          <span aria-live="polite">
            {pending === "email"
              ? createAccount
                ? "Creating account…"
                : "Signing in…"
              : createAccount
                ? "Create account"
                : "Sign in"}
          </span>
        </Button>

        {visibleError && visibleErrorSource === "email" ? (
          <AuthErrorBanner message={visibleError} />
        ) : null}
      </form>

      <div className="my-5 flex items-center gap-3 text-[13px] text-r5-fg-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-r5-border" />
        <span>or</span>
        <span className="h-px flex-1 bg-r5-border" />
      </div>

      <form onSubmit={onGoogleSubmit} className="grid gap-3">
        <Button
          type="submit"
          variant="outline"
          size="lg"
          className="w-full"
          disabled={googleBlocked}
          aria-busy={pending === "google" || undefined}
        >
          {pending === "google" ? (
            <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <GoogleMark />
          )}
          <span role={pending === "google" ? "status" : undefined} aria-live="polite">
            {pending === "google" ? "Opening Google…" : "Continue with Google"}
          </span>
        </Button>

        {visibleError && visibleErrorSource === "google" ? (
          <AuthErrorBanner message={visibleError} />
        ) : null}
      </form>

      <p className="mt-6 border-t border-r5-border pt-3 text-[14px] text-r5-fg-muted">
        {createAccount ? "Already have an account? " : "New here? "}
        <Link
          href={`${otherRoute}?next=${encodeURIComponent(next)}`}
          className="inline-flex min-h-11 items-center rounded-r5-sm font-medium text-r5-accent underline-offset-4 hover:underline focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none"
        >
          {createAccount ? "Sign in" : "Create an account"}
        </Link>
      </p>

      <div className="mt-auto flex items-center gap-6 pt-6 text-[13px] text-r5-fg-muted">
        <Link href="/terms" className={footerLinkClass}>
          Terms
        </Link>
        <Link href="/privacy" className={footerLinkClass}>
          Privacy
        </Link>
      </div>

      {isMobile ? (
        <Sheet
          open={consentOpen}
          onOpenChange={(open) => {
            if (!open) {
              closeConsentDialog();
            }
          }}
        >
          <SheetContent
            side="bottom"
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
            <SheetHeader className="px-5 pt-2 pr-12 pb-1">
              <SheetTitle>Before you continue</SheetTitle>
              <SheetDescription>
                Google will create your Readshelf account. Confirm you may store the files you
                upload.
              </SheetDescription>
            </SheetHeader>
            <div className="px-5 py-1">
              <div className="rounded-[10px] border border-r5-border bg-r5-bg px-4 py-3.5">
                {consentCheckboxBlock}
              </div>
            </div>
            <SheetFooter className="gap-2.5 px-5 pt-4">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="w-full"
                onClick={closeConsentDialog}
                disabled={pending === "google"}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                className="w-full"
                onClick={() => void agreeAndContinue()}
                disabled={!dialogAgreed || pending !== null}
                aria-busy={pending === "google" || undefined}
              >
                {pending === "google" ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                ) : null}
                Agree and continue
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog
          open={consentOpen}
          onOpenChange={(open) => {
            if (!open) {
              closeConsentDialog();
            }
          }}
        >
          <DialogContent
            size="md"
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
                Google will create your Readshelf account. Confirm you may store the files you
                upload.
              </DialogDescription>
            </DialogHeader>
            <div className="rounded-[10px] border border-r5-border bg-r5-bg px-4 py-3.5">
              {consentCheckboxBlock}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={closeConsentDialog}
                disabled={pending === "google"}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => void agreeAndContinue()}
                disabled={!dialogAgreed || pending !== null}
                aria-busy={pending === "google" || undefined}
              >
                {pending === "google" ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                ) : null}
                Agree and continue
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/** R5Banner tone=danger without action slot, per Round 5 auth error spec. */
function AuthErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-r5-md border border-r5-danger/25 bg-r5-danger-soft px-3.5 py-2.5 text-[13px] leading-[1.45] text-r5-danger"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{message}</span>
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
