import * as React from "react"
import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import { cn } from "cn"
import { Slot } from "radix-ui"

/* On phones the touch area grows to 44px; the button looks the same. (The extra 1px covers the border.) */
const TOUCH_9 = "max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-[5px]"
const TOUCH_8 = "max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-[7px]"
const TOUCH_6 = "max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-[11px]"
const TOUCH_ICON_9 = "max-md:after:absolute max-md:after:-inset-[5px]"
const TOUCH_ICON_8 = "max-md:after:absolute max-md:after:-inset-[7px]"
const TOUCH_ICON_6 = "max-md:after:absolute max-md:after:-inset-[11px]"

const buttonVariants = cva(
  "group/button relative inline-flex shrink-0 items-center justify-center rounded-r5-md border border-transparent bg-clip-padding font-sans text-[14px] font-medium whitespace-nowrap transition-colors duration-150 outline-none select-none focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] aria-invalid:focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] disabled:pointer-events-none disabled:cursor-default disabled:border-r5-border disabled:bg-r5-muted disabled:text-r5-fg-muted disabled:shadow-none aria-invalid:border-r5-danger aria-invalid:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-r5-danger)_22%,transparent)] [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary: "bg-r5-accent text-r5-on-accent hover:bg-r5-accent-hover",
        default: "bg-r5-accent text-r5-on-accent hover:bg-r5-accent-hover",
        outline:
          "border-r5-border-strong bg-r5-surface text-r5-fg shadow-r5-control hover:bg-r5-muted aria-expanded:bg-r5-muted aria-expanded:text-r5-fg",
        secondary:
          "bg-r5-muted text-r5-fg hover:bg-r5-border/70 aria-expanded:bg-r5-muted aria-expanded:text-r5-fg",
        ghost:
          "bg-transparent text-r5-fg-muted hover:bg-r5-muted hover:text-r5-fg aria-expanded:bg-r5-muted aria-expanded:text-r5-fg",
        danger:
          "bg-r5-danger text-r5-on-danger hover:bg-r5-danger/90",
        destructive:
          "bg-r5-danger text-r5-on-danger hover:bg-r5-danger/90",
        link: "text-r5-accent underline-offset-4 hover:underline",
      },
      size: {
        default: cn(
          "h-9 gap-2 px-3.5 text-[14px] has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
          TOUCH_9
        ),
        md: cn(
          "h-9 gap-2 px-3.5 text-[14px] has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
          TOUCH_9
        ),
        xs: cn(
          "h-6 gap-1 rounded-r5-sm px-2 text-xs in-data-[slot=button-group]:rounded-r5-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
          TOUCH_6
        ),
        sm: cn(
          "h-8 gap-1.5 rounded-r5-md px-3 text-[13px] in-data-[slot=button-group]:rounded-r5-md has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-3.5",
          TOUCH_8
        ),
        lg: "h-11 gap-2 px-[18px] text-[15px] has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        icon: cn("size-9", TOUCH_ICON_9),
        "icon-xs": cn(
          "size-6 rounded-r5-sm in-data-[slot=button-group]:rounded-r5-md [&_svg:not([class*='size-'])]:size-3",
          TOUCH_ICON_6
        ),
        "icon-sm": cn(
          "size-8 rounded-r5-md in-data-[slot=button-group]:rounded-r5-md",
          TOUCH_ICON_8
        ),
        "icon-lg": "size-11 rounded-r5-md",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
