"use client";

import { useId } from "react";
import type { ReactNode } from "react";
import { SELECTED_CONTROL } from "@/lib/selected-control";
import { cn } from "@/lib/utils";

export function SettingsSection({
  id,
  title,
  description,
  action,
  className,
  hidden,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** Filtered out by the section search; stays mounted so form state survives. */
  hidden?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      hidden={hidden}
      aria-labelledby={`${id}-heading`}
      className={cn("scroll-mt-6 lg:scroll-mt-8", className)}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2
            id={`${id}-heading`}
            className="font-sans text-[16px] leading-[1.35] font-semibold tracking-[-0.01em] text-r5-fg"
          >
            {title}
          </h2>
          {description ? (
            <p className="mt-1 max-w-[60ch] text-[14px] leading-[1.55] text-r5-fg-muted">
              {description}
            </p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function SettingsPanel({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-r5-lg border border-r5-border bg-r5-surface lg:rounded-none lg:border-x-0 lg:border-t lg:border-b lg:bg-transparent",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SettingsRow({
  label,
  description,
  children,
  className,
  layout = "row",
}: {
  label: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
  layout?: "row" | "stack";
}) {
  if (layout === "stack") {
    return (
      <div
        className={cn(
          "flex flex-col gap-3 border-b border-r5-border px-4 py-4 last:border-b-0 sm:px-5 lg:px-0",
          className,
        )}
      >
        <div className="min-w-0">
          <div className="text-[14px] font-medium text-r5-fg">{label}</div>
          {description ? (
            <p className="mt-0.5 text-[13px] leading-[1.5] text-r5-fg-muted">{description}</p>
          ) : null}
        </div>
        {children ? <div className="w-full min-w-0">{children}</div> : null}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-b border-r5-border px-4 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-5 lg:px-0",
        className,
      )}
    >
      <div className="min-w-0 sm:max-w-[360px]">
        <div className="text-[14px] font-medium text-r5-fg">{label}</div>
        {description ? (
          <p className="mt-0.5 text-[13px] leading-[1.5] text-r5-fg-muted">{description}</p>
        ) : null}
      </div>
      {children ? (
        <div className="w-full min-w-0 sm:w-auto sm:max-w-[360px] sm:shrink-0">{children}</div>
      ) : null}
    </div>
  );
}

export type SegmentedOption<T extends string | number> = {
  value: T;
  label: string;
  /** Small swatch shown before the label (reader paper themes). */
  swatch?: string;
};

export function SegmentedControl<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
  className,
}: {
  label: string;
  value: T | null;
  options: ReadonlyArray<SegmentedOption<T>>;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex flex-wrap gap-0.5 rounded-[9px] bg-r5-muted p-[3px]",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <label
            key={String(option.value)}
            className={cn(
              "relative inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-r5-sm px-3 text-[13px] whitespace-nowrap transition-colors duration-150 motion-reduce:transition-none sm:min-h-8",
              "has-[:focus-visible]:shadow-[0_0_0_3px_var(--color-r5-focus)] has-[:focus-visible]:outline-none",
              selected
                ? cn("font-medium", SELECTED_CONTROL)
                : "font-normal text-r5-fg-muted hover:text-r5-fg",
              disabled ? "cursor-not-allowed opacity-50" : "",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={selected}
              disabled={disabled}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.swatch ? (
              <span
                aria-hidden="true"
                className="size-3 rounded-full border border-r5-fg/20"
                style={{ backgroundColor: option.swatch }}
              />
            ) : null}
            <span>{option.label}</span>
          </label>
        );
      })}
    </div>
  );
}

export function SettingsSwitch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex min-h-11 min-w-11 items-center justify-end rounded-r5-md focus-visible:shadow-[0_0_0_3px_var(--color-r5-focus)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative block h-5 w-9 rounded-full border transition-colors duration-150 motion-reduce:transition-none",
          checked
            ? "border-r5-accent bg-r5-accent"
            : "border-r5-fg-subtle bg-r5-muted",
        )}
      >
        <span
          className={cn(
            "absolute top-[2px] left-[2px] size-3.5 rounded-full shadow-r5-control transition-transform duration-150 motion-reduce:transition-none",
            checked ? "translate-x-4 bg-r5-on-accent" : "bg-r5-fg-muted",
          )}
        />
      </span>
    </button>
  );
}
