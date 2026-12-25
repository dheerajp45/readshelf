"use client";

import { useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert, Loader2, Lock, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { FormError } from "@/components/form";
import {
  SettingsPanel,
  SettingsRow,
} from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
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
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import type { AuthMethods } from "@/lib/api";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { queryKeys } from "@/lib/queries";

const MOBILE_QUERY = "(max-width: 767px)";

function subscribeMobile(callback: () => void) {
  const mql = window.matchMedia(MOBILE_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function useIsMobile() {
  return useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false,
  );
}

export function useAuthMethods() {
  return useQuery({
    queryKey: queryKeys.authMethods,
    queryFn: () => api<AuthMethods>("/account/auth-methods"),
  });
}

function GoogleMark() {
  return (
    <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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

export function SecurityPanel() {
  const methods = useAuthMethods();

  if (methods.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading sign-in methods">
        <SettingsPanel>
          {[0, 1].map((row) => (
            <div key={row} className="border-b border-r5-border px-4 py-4 last:border-b-0 sm:px-5 lg:px-0">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="mt-2 h-3 w-52" />
            </div>
          ))}
        </SettingsPanel>
      </div>
    );
  }

  if (methods.isError) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-r5-md border border-r5-danger/25 bg-r5-danger-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-2.5">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-r5-danger" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <p className="text-[14px] font-medium text-r5-danger">Couldn&apos;t load sign-in methods.</p>
            <p className="mt-0.5 text-[13px] text-r5-danger/90">
              {methods.error instanceof Error
                ? methods.error.message
                : "Check your connection, then try again."}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 sm:min-h-8"
          onClick={() => void methods.refetch()}
        >
          <RefreshCw strokeWidth={1.75} aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  const data = methods.data;

  return (
    <SettingsPanel>
      <SettingsRow
        label="Google"
        description={
          data.hasGoogle
            ? data.hasPassword
              ? "Connected. You can sign in with Google or your password."
              : "Connected. You sign in with Google."
            : "Connect the Google account with the same email to turn on uploads and to get in if you forget your password."
        }
      >
        {data.hasGoogle ? (
          <div className="flex items-center gap-2.5 sm:justify-end">
            <GoogleMark />
            <span className="inline-flex h-5 items-center gap-1 rounded-r5-pill bg-r5-success-soft px-2 text-[12px] leading-none font-medium text-r5-success">
              <Check className="size-3" strokeWidth={2.25} aria-hidden="true" />
              Connected
            </span>
          </div>
        ) : (
          <ConnectGoogleButton />
        )}
      </SettingsRow>

      <SettingsRow
        label={data.hasPassword ? "Password" : "Set password"}
        description={
          data.hasPassword
            ? "Change the password used with your email address."
            : "Optional. Lets you sign in with email as well as Google. For safety, sign out and in again first if you signed in more than 5 minutes ago."
        }
      >
        {data.hasPassword ? <ChangePasswordDialog /> : <SetPasswordDialog />}
      </SettingsRow>
    </SettingsPanel>
  );
}

function ConnectGoogleButton() {
  const [pending, setPending] = useState(false);
  // Google sends a failed connection back here as ?error=. Account deletion shows its own.
  const params = useSearchParams();
  const returnedError = params.get("deleteAccount") ? null : params.get("error");
  const [error, setError] = useState<string | null>(
    returnedError ? authErrorMessage({ code: returnedError }) : null,
  );

  async function connect() {
    if (pending) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await authClient.linkSocial({
        provider: "google",
        callbackURL: "/settings/account",
        errorCallbackURL: "/settings/account",
      });
      if (result.error) {
        setError(authErrorMessage(result.error));
        setPending(false);
      }
    } catch {
      setError("Couldn't start Google connect. Check your connection and try again.");
      setPending(false);
    }
  }

  return (
    <div className="flex w-full flex-col items-stretch gap-2 sm:w-auto sm:items-end">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 sm:min-h-8"
        disabled={pending}
        aria-busy={pending || undefined}
        onClick={() => void connect()}
      >
        {pending ? (
          <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <GoogleMark />
        )}
        {pending ? "Opening Google…" : "Connect Google"}
      </Button>
      <FormError message={error} />
    </div>
  );
}

function SetPasswordDialog() {
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);

  function close() {
    if (pending) {
      return;
    }
    setOpen(false);
    setError(null);
    setMismatch(false);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("newPassword") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      setMismatch(true);
      setError(null);
      return;
    }
    setMismatch(false);
    setPending(true);
    setError(null);
    try {
      await api<void>("/account/password", {
        method: "POST",
        body: { newPassword, confirmPassword },
      });
      toast.success("Password set. You can sign in with email or Google.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.authMethods });
      setOpen(false);
    } catch (error_) {
      setError(
        error_ instanceof ApiError
          ? error_.message
          : "Couldn't set a password. Sign in again and try once more.",
      );
    } finally {
      setPending(false);
    }
  }

  const formId = "set-password-form";
  const fields = (
    <form id={formId} onSubmit={onSubmit} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="set-password" className="text-[13px] font-medium text-r5-fg">
          New password
        </Label>
        <Input
          id="set-password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          inputSize={isMobile ? "lg" : "md"}
          disabled={pending}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="set-password-confirm" className="text-[13px] font-medium text-r5-fg">
          Confirm password
        </Label>
        <Input
          id="set-password-confirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          inputSize={isMobile ? "lg" : "md"}
          aria-invalid={mismatch || undefined}
          aria-describedby={mismatch ? "set-password-confirm-hint" : undefined}
          disabled={pending}
          onChange={() => {
            if (mismatch) {
              setMismatch(false);
            }
          }}
        />
        {mismatch ? (
          <p id="set-password-confirm-hint" role="alert" className="text-[13px] text-r5-danger">
            Passwords do not match.
          </p>
        ) : null}
      </div>
      <FormError message={error} />
    </form>
  );

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 w-full sm:min-h-8 sm:w-auto"
        onClick={() => setOpen(true)}
      >
        <Lock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        Set password
      </Button>

      {isMobile ? (
        <Sheet open={open} onOpenChange={(next) => (!next ? close() : setOpen(true))}>
          <SheetContent side="bottom" showCloseButton={!pending}>
            <SheetHeader className="px-5 pt-2 pr-12 pb-1">
              <SheetTitle>Set password</SheetTitle>
              <SheetDescription>
                Add a password so you can sign in with email as well as Google.
              </SheetDescription>
            </SheetHeader>
            <div className="px-5">{fields}</div>
            <SheetFooter className="gap-2.5 px-5 pt-4">
              <Button type="button" variant="outline" size="lg" className="w-full" onClick={close} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" form={formId} variant="primary" size="lg" className="w-full" disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : null}
                {pending ? "Saving…" : "Set password"}
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={open} onOpenChange={(next) => (!next ? close() : setOpen(true))}>
          <DialogContent size="sm" showCloseButton={!pending}>
            <DialogHeader>
              <DialogTitle>Set password</DialogTitle>
              <DialogDescription>
                Add a password so you can sign in with email as well as Google.
              </DialogDescription>
            </DialogHeader>
            {fields}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" form={formId} variant="primary" disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : null}
                {pending ? "Saving…" : "Set password"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

function ChangePasswordDialog() {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState(false);

  function close() {
    if (pending) {
      return;
    }
    setOpen(false);
    setError(null);
    setMismatch(false);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get("currentPassword") ?? "");
    const newPassword = String(form.get("newPassword") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");
    if (newPassword !== confirmPassword) {
      setMismatch(true);
      setError(null);
      return;
    }
    setMismatch(false);
    setPending(true);
    setError(null);
    try {
      const result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (result.error) {
        setError(authErrorMessage(result.error));
        return;
      }
      toast.success("Password updated.");
      setOpen(false);
    } catch {
      setError("Couldn't reach the server, so the password may not have changed. Try again.");
    } finally {
      setPending(false);
    }
  }

  const formId = "change-password-form";
  const fields = (
    <form id={formId} onSubmit={onSubmit} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="current-password" className="text-[13px] font-medium text-r5-fg">
          Current password
        </Label>
        <Input
          id="current-password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          inputSize={isMobile ? "lg" : "md"}
          disabled={pending}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="change-password" className="text-[13px] font-medium text-r5-fg">
          New password
        </Label>
        <Input
          id="change-password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          inputSize={isMobile ? "lg" : "md"}
          disabled={pending}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="change-password-confirm" className="text-[13px] font-medium text-r5-fg">
          Confirm new password
        </Label>
        <Input
          id="change-password-confirm"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          inputSize={isMobile ? "lg" : "md"}
          aria-invalid={mismatch || undefined}
          aria-describedby={mismatch ? "change-password-confirm-hint" : undefined}
          disabled={pending}
          onChange={() => {
            if (mismatch) {
              setMismatch(false);
            }
          }}
        />
        {mismatch ? (
          <p id="change-password-confirm-hint" role="alert" className="text-[13px] text-r5-danger">
            Passwords do not match.
          </p>
        ) : null}
      </div>
      <FormError message={error} />
    </form>
  );

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11 w-full sm:min-h-8 sm:w-auto"
        onClick={() => setOpen(true)}
      >
        <Lock className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
        Change password
      </Button>

      {isMobile ? (
        <Sheet open={open} onOpenChange={(next) => (!next ? close() : setOpen(true))}>
          <SheetContent side="bottom" showCloseButton={!pending}>
            <SheetHeader className="px-5 pt-2 pr-12 pb-1">
              <SheetTitle>Change password</SheetTitle>
              <SheetDescription>Changing it signs out your other browsers.</SheetDescription>
            </SheetHeader>
            <div className="px-5">{fields}</div>
            <SheetFooter className="gap-2.5 px-5 pt-4">
              <Button type="button" variant="outline" size="lg" className="w-full" onClick={close} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" form={formId} variant="primary" size="lg" className="w-full" disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : null}
                {pending ? "Saving…" : "Change password"}
              </Button>
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={open} onOpenChange={(next) => (!next ? close() : setOpen(true))}>
          <DialogContent size="sm" showCloseButton={!pending}>
            <DialogHeader>
              <DialogTitle>Change password</DialogTitle>
              <DialogDescription>Changing it signs out your other browsers.</DialogDescription>
            </DialogHeader>
            {fields}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close} disabled={pending}>
                Cancel
              </Button>
              <Button type="submit" form={formId} variant="primary" disabled={pending}>
                {pending ? <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : null}
                {pending ? "Saving…" : "Change password"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
