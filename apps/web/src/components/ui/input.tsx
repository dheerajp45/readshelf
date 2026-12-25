import * as React from "react"
import { cn } from "cn"

function Input({
  className,
  type,
  inputSize = "md",
  ...props
}: React.ComponentProps<"input"> & {
  inputSize?: "md" | "lg"
}) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "w-full min-w-0 rounded-r5-md border border-r5-border-strong bg-r5-surface px-3 py-1 text-base text-r5-fg transition-colors duration-150 outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-r5-fg placeholder:text-r5-fg-subtle focus-visible:border-r5-accent focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-r5-border disabled:bg-r5-muted disabled:text-r5-fg-subtle aria-invalid:border-r5-danger aria-invalid:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-r5-danger)_22%,transparent)] aria-invalid:focus-visible:shadow-[0_0_0_3px_var(--color-r5-danger)] md:text-[14px]",
        inputSize === "lg" ? "h-11" : "h-9 max-md:h-11",
        className
      )}
      {...props}
    />
  )
}

export { Input }
