"use client"

import * as React from "react"
import { cn } from "cn"
import { Progress as ProgressPrimitive } from "radix-ui"

const PROGRESS_TONE = {
  accent: "bg-r5-accent",
  success: "bg-r5-success",
  warning: "bg-r5-warning",
  danger: "bg-r5-danger",
} as const

function Progress({
  className,
  value,
  size = "sm",
  tone = "accent",
  ...props
}: React.ComponentProps<typeof ProgressPrimitive.Root> & {
  size?: "sm" | "md"
  tone?: keyof typeof PROGRESS_TONE
}) {
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      data-size={size}
      data-tone={tone}
      className={cn(
        "relative flex w-full items-center overflow-hidden rounded-r5-pill bg-r5-muted",
        size === "md" ? "h-1.5" : "h-1",
        className
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className={cn(
          "size-full flex-1 rounded-r5-pill transition-transform duration-150 ease-r5",
          PROGRESS_TONE[tone]
        )}
        style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
      />
    </ProgressPrimitive.Root>
  )
}

export { Progress }
