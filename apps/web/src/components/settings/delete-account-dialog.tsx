"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/form";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { api, ApiError } from "@/lib/api";
import { authClient, authErrorMessage } from "@/lib/auth-client";

/** D103: return from Google, explicitly confirm the account, then delete. Never delete on redirect. */
export function DeleteAccountDialog({ email }: { email: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const returnedFromGoogle = params.get("deleteAccount") === "1";
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(returnedFromGoogle);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(!returnedFromGoogle);

  async function signInAgain() {
    if (pending) {
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/settings?deleteAccount=1",
        errorCallbackURL: "/settings?deleteAccount=1",
        loginHint: email,
        additionalData: { purpose: "delete-account" },
      });
      if (result.error) {
        setError(authErrorMessage(result.error));
        setPending(false);
      }
    } catch {
      setError("Couldn't start Google sign-in. Check your connection and try again.");
      setPending(false);
    }
  }

  function close() {
    setOpen(false);
    setNeedsSignIn(true);
    setError(null);
    router.replace("/settings", { scroll: false });
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    const confirmEmail = String(new FormData(event.currentTarget).get("confirmEmail")).trim();
    setPending(true);
    setError(null);
    try {
      await api<void>("/account", { method: "DELETE", body: { confirmEmail } });
      queryClient.clear();
      toast.success("Your account and all its books were deleted.");
      router.replace("/");
      router.refresh();
    } catch (error_) {
      if (error_ instanceof ApiError && error_.code === "REAUTH_REQUIRED") {
        setNeedsSignIn(true);
      }
      setError(
        error_ instanceof Error ? error_.message : "Couldn't delete the account. Try again.",
      );
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) {
          if (next) {
            setOpen(true);
          } else {
            close();
          }
        }
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/40 min-h-11 px-4"
        >
          Delete account
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <form onSubmit={onSubmit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl font-medium">
              Delete your account?
            </DialogTitle>
            <DialogDescription>
              This permanently deletes your Readshelf account, every uploaded book file, your
              reading progress, device sessions, webhooks, highlights, bookmarks, and notes. You
              will be signed out on all devices. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm break-all">Account: {email}</p>
          {needsSignIn || params.get("error") ? (
            <p className="text-muted-foreground text-sm">
              Continue with the same Google account, then confirm deletion here. Signing in does not
              delete anything.
            </p>
          ) : (
            <Field
              id="confirm-email"
              name="confirmEmail"
              type="email"
              label="Type your account email to confirm"
              autoComplete="off"
              required
              autoFocus
            />
          )}
          <FormError
            message={
              error ??
              (params.get("error") ? authErrorMessage({ code: params.get("error")! }) : null)
            }
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close} disabled={pending}>
              Keep my account
            </Button>
            {needsSignIn || params.get("error") ? (
              <Button type="button" onClick={() => void signInAgain()} disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                Continue with Google
              </Button>
            ) : (
              <Button type="submit" variant="destructive" disabled={pending}>
                {pending ? <Loader2 className="animate-spin" /> : null}
                Delete everything
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
