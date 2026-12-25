"use client";

import { useId, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CircleAlert, Loader2 } from "lucide-react";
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
import { useWaitedLong } from "@/hooks/use-waited-long";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { safeAuthNext } from "@/lib/auth-navigation";
import { CONTACT_EMAIL } from "@/lib/contact";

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
  "inline-flex min-h-11 min-w-11 items-center rounded-r5-sm underline decoration-r5-border-strong underline-offset-4 transition-colors duration-150 hover:text-r5-fg hover:decoration-r5-fg focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none";

/**
 * Sign-in / sign-up for email+password and Google (D106, D117).
 * Signup opens a consent dialog (bottom sheet on mobile) when the terms box is unchecked (D109).
 */
export function GoogleSignInForm({ createAccount = false }: { createAccount?: boolean }) {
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
  const [helpOpen, setHelpOpen] = useState(false);
  const slow = useWaitedLong(pending !== null);
  const dialogCheckboxId = useId();
  const route = createAccount ? "/sign-up" : "/sign-in";
  const otherRoute = createAccount ? "/sign-in" : "/sign-up";
  const callbackError = params.get("error");
  const visibleError = error ?? (callbackError ? authErrorMessage({ code: callbackError }) : null);
  const visibleErrorSource = error ? errorSource : callbackError ? "google" : null;

  async function onEmailSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || (createAccount && !agreed)) {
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
      const result = createAccount
        ? await authClient.signUp.email(
            { email, password, name: name || email.split("@")[0] || "Reader" },
            { headers: { "x-terms-accepted": "true" } },
          )
        : await authClient.signIn.email({ email, password });
      if (result.error) {
        setError(authErrorMessage(result.error));
        setErrorSource("email");
        setPending(null);
        return;
      }
      // A full page load starts clean, with nothing left from an earlier session.
      window.location.replace(next);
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
        className="text-r5-fg block cursor-pointer text-[14px] leading-[1.55] font-normal"
      >
        <ConsentText />
      </Label>
    </div>
  );

  const googleForm = (
    <form onSubmit={onGoogleSubmit} className={createAccount ? "grid gap-3" : "roomy:mt-6 mt-4 grid gap-3.5"}>
      <Button
        type="submit"
        variant="outline"
        size="lg"
        className="roomy:h-11 w-full md:h-10"
        disabled={pending !== null}
        aria-busy={pending === "google" || undefined}
      >
        {pending === "google" ? (
          <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <GoogleMark />
        )}
        <span aria-live="polite">
          {pending === "google" ? "Opening Google…" : "Continue with Google"}
        </span>
      </Button>

      {slow && pending === "google" ? <WakingLine /> : null}
      {visibleError && visibleErrorSource === "google" ? (
        <AuthErrorBanner message={visibleError} />
      ) : null}
    </form>
  );

  const emailForm = (
    <form
      onSubmit={onEmailSubmit}
      className={
        createAccount
          ? "roomy:mt-6 roomy:gap-3.5 mt-4 grid gap-2.5"
          : "roomy:gap-4 grid gap-3"
      }
    >
      {createAccount ? (
        <div className="roomy:gap-1.5 grid gap-1">
          <Label htmlFor="auth-name" className="text-r5-fg text-[13px] font-medium">
            Name
          </Label>
          <Input
            id="auth-name"
            name="name"
            type="text"
            autoComplete="name"
            maxLength={80}
            inputSize="lg"
            className="roomy:h-11 md:h-10"
            disabled={pending !== null}
          />
        </div>
      ) : null}

      <div className="roomy:gap-1.5 grid gap-1">
        <Label htmlFor="auth-email" className="text-r5-fg text-[13px] font-medium">
          Email
        </Label>
        <Input
          id="auth-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          inputSize="lg"
          className="roomy:h-11 md:h-10"
          disabled={pending !== null}
        />
      </div>

      <div className="roomy:gap-1.5 grid gap-1">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="auth-password" className="text-r5-fg text-[13px] font-medium">
            Password
          </Label>
          {createAccount ? (
            <p id="auth-password-hint" className="text-r5-fg-muted text-[13px] leading-none">
              At least 8 characters
            </p>
          ) : (
            // The invisible edge makes a 44px touch target without a taller row.
            <button
              type="button"
              aria-expanded={helpOpen}
              aria-controls="auth-password-help"
              onClick={() => setHelpOpen((open) => !open)}
              className={`relative text-[13px] leading-5 after:absolute after:-inset-x-2 after:-top-4 after:-bottom-2 ${inlineLinkClass}`}
            >
              Forgot password?
            </button>
          )}
        </div>
        <Input
          id="auth-password"
          name="password"
          type="password"
          autoComplete={createAccount ? "new-password" : "current-password"}
          aria-describedby={createAccount ? "auth-password-hint" : undefined}
          required
          minLength={8}
          maxLength={128}
          inputSize="lg"
          className="roomy:h-11 md:h-10"
          disabled={pending !== null}
        />
        {createAccount ? null : (
          <p
            id="auth-password-help"
            hidden={!helpOpen}
            className="text-r5-fg-muted mt-1 text-[13px] leading-[1.55]"
          >
            If you connected Google, choose Continue with Google above. There is no password
            reset email yet. For other help,{" "}
            {CONTACT_EMAIL ? (
              <>
                write to{" "}
                <a href={`mailto:${CONTACT_EMAIL}`} className={`break-all ${inlineLinkClass}`}>
                  {CONTACT_EMAIL}
                </a>
              </>
            ) : (
              <>
                see the contact on the{" "}
                <Link href="/report#how-to-contact-us" className={inlineLinkClass}>
                  Report page
                </Link>
              </>
            )}
            .
          </p>
        )}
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
            className="text-r5-fg roomy:text-[14px] roomy:leading-[1.55] block cursor-pointer text-[13px] leading-[1.45] font-normal"
          >
            <ConsentText />
          </Label>
        </div>
      ) : null}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        className="roomy:h-11 mt-1 w-full md:h-10"
        disabled={pending !== null || (createAccount && !agreed)}
        aria-busy={pending === "email" || undefined}
      >
        {pending === "email" ? (
          <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
        ) : null}
        <span aria-live="polite">
          {createAccount
            ? pending === "email"
              ? "Creating account…"
              : "Create account"
            : pending === "email"
              ? "Signing in…"
              : "Sign in"}
        </span>
      </Button>

      {slow && pending === "email" ? <WakingLine /> : null}
      {visibleError && visibleErrorSource === "email" ? (
        <AuthErrorBanner message={visibleError} />
      ) : null}
    </form>
  );

  return (
    <div className="auth-formContent text-left">
      <h1 className="auth-title roomy:text-[28px] text-r5-fg mt-3 font-sans text-[24px] leading-[1.2] font-semibold tracking-[-0.025em] md:mt-0">
        {createAccount ? "Start your shelf" : "Open your shelf"}
      </h1>
      <p className="auth-subtitle roomy:mt-1.5 roomy:text-[15px] text-r5-fg-muted mt-1 text-[14px] leading-[1.5]">
        {createAccount ? "A home for your books and notes." : "Pick up where you left off."}
      </p>

      {createAccount ? emailForm : googleForm}
      <div className="roomy:my-5 text-r5-fg-muted my-2.5 flex items-center gap-3 text-[13px]">
        <span aria-hidden="true" className="bg-r5-border h-px flex-1" />
        <span>{createAccount ? "or" : "or use your password"}</span>
        <span aria-hidden="true" className="bg-r5-border h-px flex-1" />
      </div>
      {createAccount ? googleForm : emailForm}

      <div className="roomy:mt-6 roomy:border-t roomy:border-r5-border roomy:pt-5 mt-2 flex flex-wrap items-center justify-between gap-x-4 md:mt-4 md:gap-y-1.5">
        <p className="text-r5-fg-muted text-[14px]">
          {createAccount ? "Already have an account? " : "New here? "}
          <Link
            href={`${otherRoute}?next=${encodeURIComponent(next)}`}
            className="rounded-r5-sm text-r5-accent inline-flex min-h-11 min-w-11 items-center font-medium underline-offset-4 hover:underline focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none md:min-h-0"
          >
            {createAccount ? "Sign in" : "Create an account"}
          </Link>
        </p>

        <div
          className={`text-r5-fg-muted flex items-center gap-5 text-[13px] ${createAccount ? "max-md:hidden" : ""}`}
        >
          <Link href="/terms" className={footerLinkClass}>
            Terms
          </Link>
          <Link href="/privacy" className={footerLinkClass}>
            Privacy
          </Link>
        </div>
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
              <div className="border-r5-border bg-r5-bg rounded-[10px] border px-4 py-3.5">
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
            <div className="border-r5-border bg-r5-bg rounded-[10px] border px-4 py-3.5">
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

/** The words people agree to, on the page and in the dialog. */
function ConsentText() {
  return (
    <>
      I&apos;ll only upload files I have the right to store. I agree to the{" "}
      <Link href="/terms" target="_blank" className={inlineLinkClass}>
        terms
      </Link>{" "}
      and have read the{" "}
      <Link href="/privacy" target="_blank" className={inlineLinkClass}>
        privacy notice
      </Link>
      .
    </>
  );
}

function WakingLine() {
  return (
    <p role="status" className="text-r5-fg-muted text-[13px] leading-[1.45]">
      The server is waking up. This can take up to a minute.
    </p>
  );
}

/** R5Banner tone=danger without action slot, per Round 5 auth error spec. */
function AuthErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-r5-md border-r5-danger/25 bg-r5-danger-soft text-r5-danger flex items-start gap-2.5 border px-3.5 py-2.5 text-[13px] leading-[1.45]"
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
