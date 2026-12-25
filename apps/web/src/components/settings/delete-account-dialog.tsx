"use client";

import { useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { FormError } from "@/components/form";
import { useAuthMethods } from "@/components/settings/security-panel";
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
import { api, ApiError } from "@/lib/api";
import { markLeaving } from "@/hooks/use-sign-out";
import { authClient, authErrorMessage, useSession } from "@/lib/auth-client";
import { clearPrivateBrowserDataOnLeave } from "@/lib/private-data";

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

/** Delete with the account password when set, otherwise a fresh Google reauth + email confirm. */
export function DeleteAccountDialog({
  email,
  triggerIcon,
}: {
  email: string;
  triggerIcon?: React.ReactNode;
}) {
  const isMobile = useIsMobile();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const returnedFromGoogle = params.get("deleteAccount") === "1";
  const queryClient = useQueryClient();
  const { refetch: refetchSession } = useSession();
  const methods = useAuthMethods();
  const hasPassword = methods.data?.hasPassword === true;
  const [open, setOpen] = useState(returnedFromGoogle);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleReady, setGoogleReady] = useState(returnedFromGoogle);

  const usePasswordPath = hasPassword;
  const needsGoogleStep = !usePasswordPath && !googleReady;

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
    setGoogleReady(false);
    setError(null);
    router.replace(pathname, { scroll: false });
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {
      return;
    }
    const form = new FormData(event.currentTarget);
    const confirmEmail = String(form.get("confirmEmail")).trim();
    const password = String(form.get("password") ?? "");
    setPending(true);
    setError(null);
    try {
      await api<void>("/account", {
        method: "DELETE",
        body: {
          confirmEmail,
          ...(usePasswordPath ? { password } : {}),
        },
      });
      markLeaving();
      queryClient.clear();
      clearPrivateBrowserDataOnLeave();
      void refetchSession();
      toast.success("Your account and all its books were deleted.");
      router.replace("/");
      router.refresh();
    } catch (error_) {
      if (error_ instanceof ApiError && error_.code === "REAUTH_REQUIRED" && !usePasswordPath) {
        setGoogleReady(false);
      }
      setError(
        error_ instanceof Error ? error_.message : "Couldn't delete the account. Try again.",
      );
      setPending(false);
    }
  }

  const formId = "delete-account-form";
  const showGoogleStep = needsGoogleStep || Boolean(params.get("error"));
  const formBody = (
    <form id={formId} onSubmit={onSubmit} className="grid gap-4">
      <p className="text-[14px] break-all text-r5-fg">
        <span className="text-r5-fg-muted">Account: </span>
        <span className="font-medium">{email}</span>
      </p>
      {showGoogleStep ? (
        <p className="text-[13px] leading-[1.55] text-r5-fg-muted">
          Continue with the same Google account, then confirm deletion here. Signing in does not
          delete anything.
        </p>
      ) : (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor="confirm-email" className="text-[13px] font-medium text-r5-fg">
              Type your account email to confirm
            </Label>
            <Input
              id="confirm-email"
              name="confirmEmail"
              type="email"
              autoComplete="off"
              inputSize={isMobile ? "lg" : "md"}
              required
              autoFocus
            />
          </div>
          {usePasswordPath ? (
            <div className="grid gap-1.5">
              <Label htmlFor="delete-password" className="text-[13px] font-medium text-r5-fg">
                Account password
              </Label>
              <Input
                id="delete-password"
                name="password"
                type="password"
                autoComplete="current-password"
                inputSize={isMobile ? "lg" : "md"}
                required
              />
            </div>
          ) : null}
        </>
      )}
      <FormError
        message={
          error ??
          (params.get("error") ? authErrorMessage({ code: params.get("error")! }) : null)
        }
      />
    </form>
  );

  const descriptionText =
    "This permanently deletes your Readshelf account, every uploaded book file, your reading progress, highlights, bookmarks, notes, and webhooks. You will be signed out in every browser. This cannot be undone.";

  return (
    <>
      <Button
        type="button"
        variant="danger"
        size="sm"
        className="min-h-11 w-full sm:min-h-8 sm:w-auto"
        onClick={() => {
          setOpen(true);
          setGoogleReady(returnedFromGoogle);
        }}
      >
        {triggerIcon}
        Delete account
      </Button>

      {isMobile ? (
        <Sheet
          open={open}
          onOpenChange={(next) => {
            if (!pending) {
              if (next) {
                setOpen(true);
                setGoogleReady(returnedFromGoogle);
              } else {
                close();
              }
            }
          }}
        >
          <SheetContent side="bottom" showCloseButton={!pending}>
            <SheetHeader className="px-5 pt-2 pr-12 pb-1">
              <SheetTitle>Delete your account?</SheetTitle>
              <SheetDescription>{descriptionText}</SheetDescription>
            </SheetHeader>
            <div className="px-5">{formBody}</div>
            <SheetFooter className="gap-2.5 px-5 pt-4">
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="w-full"
                onClick={close}
                disabled={pending}
              >
                Keep my account
              </Button>
              {showGoogleStep ? (
                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  onClick={() => void signInAgain()}
                  disabled={pending}
                >
                  {pending ? <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : null}
                  Continue with Google
                </Button>
              ) : (
                <Button
                  type="submit"
                  form={formId}
                  variant="danger"
                  size="lg"
                  className="w-full"
                  disabled={pending}
                >
                  {pending ? <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : null}
                  Delete everything
                </Button>
              )}
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog
          open={open}
          onOpenChange={(next) => {
            if (!pending) {
              if (next) {
                setOpen(true);
                setGoogleReady(returnedFromGoogle);
              } else {
                close();
              }
            }
          }}
        >
          <DialogContent size="md" className="max-h-[90dvh] overflow-y-auto" showCloseButton={!pending}>
            <DialogHeader>
              <DialogTitle>Delete your account?</DialogTitle>
              <DialogDescription>{descriptionText}</DialogDescription>
            </DialogHeader>
            {formBody}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close} disabled={pending}>
                Keep my account
              </Button>
              {showGoogleStep ? (
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => void signInAgain()}
                  disabled={pending}
                >
                  {pending ? <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : null}
                  Continue with Google
                </Button>
              ) : (
                <Button type="submit" form={formId} variant="danger" disabled={pending}>
                  {pending ? <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" /> : null}
                  Delete everything
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
