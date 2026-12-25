"use client"

import * as React from "react"
import { cn } from "cn"
import { Checkbox as CheckboxPrimitive } from "radix-ui"
import { CheckIcon } from "lucide-react"

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  // `!` keeps it square where a page stretches every button to 44px; ::after is the 44px touch area.
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "peer relative flex size-5! min-h-0! min-w-0! shrink-0 items-center justify-center rounded-r5-sm border p-0! border-r5-fg-subtle bg-r5-surface transition-colors duration-150 outline-none group-has-disabled/field:opacity-50 after:absolute after:-inset-[13px] focus-visible:border-r5-accent focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] disabled:cursor-not-allowed disabled:border-r5-border disabled:bg-r5-muted disabled:text-r5-fg-subtle aria-invalid:border-r5-danger aria-invalid:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-r5-danger)_22%,transparent)] data-checked:border-r5-accent data-checked:bg-r5-accent data-checked:text-r5-on-accent",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
      >
        <CheckIcon strokeWidth={2.25} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
