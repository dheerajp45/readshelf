"use client";

import { useEffect } from "react";

/** Registers the install shell service worker (D054). No offline book cache. */
export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {return;}
    // localhost + https only; Next rewrite origin stays first-party
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      // Install still works via manifest on browsers that don't need a SW
    });
  }, []);
  return null;
}
