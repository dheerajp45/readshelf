"use client";

import { useState } from "react";
import { Loader2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { authClient, authErrorMessage } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

/** Soft verify gate (D041): reading is open, uploading waits for a confirmed email. */
export function VerifyEmailNotice({ email, className }: { email: string; className?: string }) {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function resend() {
    if (pending) {return;}
    setPending(true);
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: "/library?verified=1" });
    setPending(false);
    if (error) {
      toast.error(authErrorMessage(error));
      return;
    }
    setSent(true);
    toast.success(`Sent a new confirmation link to ${email}.`);
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 rounded-md border bg-card px-4 py-3", className)}>
      <Mail className="size-4 shrink-0 text-muted-foreground" />
      <p className="min-w-0 flex-1 text-sm">
        Confirm <span className="font-medium">{email}</span> to start uploading. The link is in your inbox.
      </p>
      <Button variant="outline" size="sm" onClick={resend} disabled={pending || sent}>
        {pending ? <Loader2 className="animate-spin" /> : null}
        {sent ? "Link sent" : "Send again"}
      </Button>
    </div>
  );
}
