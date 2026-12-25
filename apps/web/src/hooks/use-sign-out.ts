"use client";

import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { clearPrivateBrowserDataOnLeave } from "@/lib/private-data";

/** Set while this tab leaves on purpose, so the app shell doesn't also redirect to sign-in. */
let leaving = false;

export function isLeaving() {
  return leaving;
}

export function markLeaving() {
  leaving = true;
}

/** True when the server ended the session (or it was already gone). */
export async function requestSignOut(): Promise<boolean> {
  try {
    const { error } = await authClient.signOut();
    return !error || error.status === 401;
  } catch {
    return false;
  }
}

/** Sign out, and say so when it didn't work (F4). */
export function useSignOut() {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  const signOut = useCallback(async () => {
    if (leaving) {
      return;
    }
    leaving = true;
    setPending(true);
    const id = "sign-out";
    toast.loading("Signing out…", { id, description: undefined, action: undefined });
    if (!(await requestSignOut())) {
      leaving = false;
      setPending(false);
      toast.error("Couldn't sign you out", {
        id,
        description:
          "You may still be signed in on this browser. Check your connection and try again.",
        duration: 15_000,
      });
      return;
    }
    queryClient.clear();
    clearPrivateBrowserDataOnLeave();
    // A full page load also drops open books and anything else kept in memory.
    window.location.replace("/");
  }, [queryClient]);

  return { signOut, pending };
}
