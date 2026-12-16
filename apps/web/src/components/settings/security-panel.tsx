"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, CircleAlert, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/form";
import {
  SettingsPanel,
  SettingsRow,
} from "@/components/settings/settings-ui";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError } from "@/lib/api";
import type { AuthMethods } from "@/lib/api";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { queryKeys } from "@/lib/queries";

export function useAuthMethods() {
  return useQuery({
    queryKey: queryKeys.authMethods,
    queryFn: () => api<AuthMethods>("/account/auth-methods"),
  });
}

export function SecurityPanel() {
  const methods = useAuthMethods();

  if (methods.isPending) {
    return (
      <div aria-busy="true" aria-label="Loading sign-in methods">
        <SettingsPanel>
          {[0, 1].map((row) => (
            <div key={row} className="border-b px-5 py-4 last:border-b-0 sm:px-6">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="mt-2 h-3.5 w-52" />
            </div>
          ))}
        </SettingsPanel>
      </div>
    );
  }

  if (methods.isError) {
    return (
      <SettingsPanel>
        <div className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-start gap-3">
            <CircleAlert className="text-destructive mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[15px] font-medium">Couldn&apos;t load sign-in methods</p>
              <p className="text-muted-foreground mt-0.5 text-[13.5px]">
                {methods.error instanceof Error
                  ? methods.error.message
                  : "Check your connection and try again."}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0 px-4"
            onClick={() => void methods.refetch()}
          >
            Retry
          </Button>
        </div>
      </SettingsPanel>
    );
  }

  const data = methods.data;

  return (
    <div className="space-y-8">
      <SettingsPanel>
        <SettingsRow
          label="Google"
          description={
            data.hasGoogle
              ? "Connected. You can sign in with Google or email and password once a password is set."
              : "Optional. Connect the Google account that uses the same email as this Readshelf account."
          }
        >
          {data.hasGoogle ? (
            <span className="border-border bg-secondary/50 inline-flex min-h-9 items-center gap-2 rounded-md border px-3 text-[13px] font-medium">
              <BadgeCheck className="size-4" aria-hidden="true" />
              Connected
            </span>
          ) : (
            <ConnectGoogleButton />
          )}
        </SettingsRow>

        <SettingsRow
          label={data.hasPassword ? "Password" : "Set password"}
          description={
            data.hasPassword
              ? "Change the password used with your email address."
              : "Add a password so you can sign in with email as well as Google. Sign in again first if you have been idle."
          }
          className="sm:items-start"
        >
          {data.hasPassword ? <ChangePasswordForm /> : <SetPasswordForm />}
        </SettingsRow>
      </SettingsPanel>
    </div>
  );
}

function ConnectGoogleButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function connect() {
    if (pending) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await authClient.linkSocial({
        provider: "google",
        callbackURL: "/settings",
        errorCallbackURL: "/settings",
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
        className="min-h-11 px-4"
        disabled={pending}
        onClick={() => void connect()}
      >
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        Connect Google
      </Button>
      <FormError message={error} />
    </div>
  );
}

function SetPasswordForm() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    const form = new FormData(event.currentTarget);
    const newPassword = String(form.get("newPassword") ?? "");
    const confirmPassword = String(form.get("confirmPassword") ?? "");
    setPending(true);
    setError(null);
    try {
      await api<void>("/account/password", {
        method: "POST",
        body: { newPassword, confirmPassword },
      });
      toast.success("Password set. You can sign in with email or Google.");
      event.currentTarget.reset();
      void queryClient.invalidateQueries({ queryKey: queryKeys.authMethods });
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

  return (
    <form onSubmit={onSubmit} className="grid w-full max-w-sm gap-3 sm:justify-items-end">
      <Field
        id="set-password"
        name="newPassword"
        type="password"
        label="New password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        disabled={pending}
        className="w-full"
      />
      <Field
        id="set-password-confirm"
        name="confirmPassword"
        type="password"
        label="Confirm password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        disabled={pending}
        className="w-full"
      />
      <FormError message={error} />
      <Button type="submit" className="min-h-11 px-4" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        Set password
      </Button>
    </form>
  );
}

function ChangePasswordForm() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
      setError("Passwords do not match.");
      return;
    }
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
      event.currentTarget.reset();
    } catch {
      setError("Couldn't change the password. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid w-full max-w-sm gap-3 sm:justify-items-end">
      <Field
        id="current-password"
        name="currentPassword"
        type="password"
        label="Current password"
        autoComplete="current-password"
        required
        disabled={pending}
        className="w-full"
      />
      <Field
        id="change-password"
        name="newPassword"
        type="password"
        label="New password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        disabled={pending}
        className="w-full"
      />
      <Field
        id="change-password-confirm"
        name="confirmPassword"
        type="password"
        label="Confirm new password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        disabled={pending}
        className="w-full"
      />
      <FormError message={error} />
      <Button type="submit" className="min-h-11 px-4" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        Change password
      </Button>
    </form>
  );
}
