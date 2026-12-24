"use client";

import { useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

export function ThemeToggle({
  className,
  showLabel = false,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  // Animate only after a press, never on page load.
  const [pressed, setPressed] = useState(false);
  const iconMotion = pressed && "theme-icon-turn";
  const isDark = resolvedTheme === "dark";

  return (
    <button
      type="button"
      onClick={() => {
        setPressed(true);
        setTheme(isDark ? "light" : "dark");
      }}
      aria-label="Toggle color theme"
      title="Toggle color theme"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-r5-md text-r5-fg-muted transition-colors duration-150",
        "hover:bg-r5-muted hover:text-r5-fg",
        "focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none",
        showLabel ? "h-9 gap-2 px-3 text-[14px] font-medium" : "size-9",
        className,
      )}
    >
      <Sun className={cn("hidden size-4 dark:block", iconMotion)} strokeWidth={1.75} aria-hidden="true" />
      <Moon className={cn("block size-4 dark:hidden", iconMotion)} strokeWidth={1.75} aria-hidden="true" />
      {showLabel ? (
        <span aria-hidden="true">
          <span className="dark:hidden">Dark</span>
          <span className="hidden dark:inline">Light</span>
        </span>
      ) : null}
    </button>
  );
}
