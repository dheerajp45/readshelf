"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner } from 'sonner';
import type { ToasterProps } from 'sonner';
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      mobileOffset={{ bottom: 84 }}
      icons={{
        success: (
          <CircleCheckIcon className="size-4 text-r5-success" strokeWidth={1.75} />
        ),
        info: (
          <InfoIcon className="size-4 text-r5-accent" strokeWidth={1.75} />
        ),
        warning: (
          <TriangleAlertIcon className="size-4 text-r5-warning" strokeWidth={1.75} />
        ),
        error: (
          <OctagonXIcon className="size-4 text-r5-danger" strokeWidth={1.75} />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin text-r5-fg-muted" strokeWidth={1.75} />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--color-r5-raised)",
          "--normal-text": "var(--color-r5-fg)",
          "--normal-border": "var(--color-r5-border)",
          "--border-radius": "var(--radius-r5-lg)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "cn-toast !rounded-r5-lg !border !border-r5-border !bg-r5-raised !text-r5-fg !shadow-r5-raised !font-sans !text-[14px]",
          description: "!text-r5-fg-muted !text-[13px]",
          actionButton:
            "max-md:!min-h-11 !rounded-r5-md !border !border-r5-border-strong !bg-r5-surface !text-r5-fg !font-medium !text-[13px]",
          cancelButton:
            "max-md:!min-h-11 !rounded-r5-md !bg-r5-muted !text-r5-fg !font-medium !text-[13px]",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
