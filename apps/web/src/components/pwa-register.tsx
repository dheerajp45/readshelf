"use client";

import { useEffect } from "react";

/** Registers the install worker (D054). Each visit also checks for a newer one. */
export function PwaRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }
    const register = () => {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {
        // Installing still works from the manifest in browsers that block workers
      });
    };
    // Nothing needs the worker, so it waits until the page itself has loaded.
    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);
  return null;
}
