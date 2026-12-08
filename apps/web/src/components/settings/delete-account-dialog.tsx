"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
import { api } from "@/lib/api";

/** Self-serve deletion (D094): re-enter password → everything is removed → signed out everywhere. */
export function DeleteAccountDialog() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) {return;}
    const password = String(new FormData(event.currentTarget).get("password"));
    setPending(true);
    setError(null);
    try {
      await api<void>("/account", { method: "DELETE", body: { password } });
      queryClient.clear();
      toast.success("Your account and all its books were deleted.");
      router.replace("/");
      router.refresh();
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "Couldn't delete the account. Try again.");
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
      <DialogTrigger asChild>
        <Button variant="destructive">Delete my account</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={onSubmit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl font-medium">Delete your account?</DialogTitle>
            <DialogDescription>
              Every book file, your reading progress, highlights and notes will be permanently deleted, and
              you&apos;ll be signed out on all devices.
            </DialogDescription>
          </DialogHeader>
          <Field
            id="delete-password"
            name="password"
            type="password"
            label="Enter your password to confirm"
            autoComplete="current-password"
            required
            autoFocus
          />
          <FormError message={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Keep my account
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : null}
              Delete everything
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
