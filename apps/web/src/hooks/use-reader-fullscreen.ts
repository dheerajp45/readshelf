"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { shouldIgnoreReaderKey } from "@/components/reader/reader-keys";

const CHROME_HIDE_MS = 2800;
const CHROME_FOCUS_SELECTOR = ".reader-topbar, .reader-footer, .reader-viewbar, .reader-fab-wrap";

/** Fullscreen the document so portalled menus, dialogs and toasts stay usable. */
export function useReaderFullscreen(keepControls: boolean) {
  const [active, setActive] = useState(false);
  const [visible, setVisible] = useState(true);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const owned = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const keepControlsRef = useRef(keepControls);

  useEffect(() => {
    keepControlsRef.current = keepControls;
  }, [keepControls]);

  const clearHideTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const scheduleHide = useCallback(() => {
    clearHideTimer();
    if (!active || keepControlsRef.current) {
      return;
    }
    timer.current = setTimeout(() => {
      // Do not hide the control a keyboard user is currently operating.
      const focused = document.activeElement;
      if (!focused?.matches(":focus-visible") || !focused.closest(CHROME_FOCUS_SELECTOR)) {
        setVisible(false);
      }
    }, CHROME_HIDE_MS);
  }, [active, clearHideTimer]);

  const reveal = useCallback(() => {
    setVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  useEffect(() => {
    if (active && !keepControls) {
      scheduleHide();
    } else {
      clearHideTimer();
    }
    return clearHideTimer;
  }, [active, keepControls, scheduleHide, clearHideTimer]);

  useEffect(() => {
    const changed = () => {
      if (owned.current && !document.fullscreenElement) {
        owned.current = false;
        setActive(false);
      }
    };
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      if (owned.current && document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  const toggle = useCallback(async () => {
    if (pending.current) {
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      if (active) {
        if (owned.current && document.fullscreenElement) {
          await document.exitFullscreen();
        }
        owned.current = false;
        setActive(false);
        setVisible(true);
      } else if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        owned.current = true;
        setActive(true);
        setVisible(true);
      } else {
        setActive(true);
        setVisible(true);
        toast.info("Focus view is on. This browser keeps its address bar visible.");
      }
    } catch {
      toast.error("Couldn't change fullscreen. Try the fullscreen button again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [active]);

  const onKey = useCallback(
    (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      // Browser fullscreen exits on Escape itself; fullscreenchange clears our flag.
      if (event.key === "Escape" && active && !document.fullscreenElement) {
        if (keepControlsRef.current) {
          return;
        }
        setActive(false);
        setVisible(true);
        return;
      }
      if (
        !event.repeat &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        event.key.toLowerCase() === "f" &&
        !shouldIgnoreReaderKey(event)
      ) {
        event.preventDefault();
        void toggle();
      } else if (event.key === "Tab") {
        reveal();
      }
    },
    [active, toggle, reveal],
  );

  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onKey]);

  return { active, hidden: active && !visible && !keepControls, busy, toggle, reveal, onKey };
}
