"use client";

import { useId } from "react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SettingsSection({
  id,
  title,
  description,
  action,
  className,
  children,
}: {
  id: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className={cn("scroll-mt-24 lg:scroll-mt-8", className)}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2
            id={`${id}-heading`}
            className="font-serif text-[22px] leading-tight font-medium tracking-[-0.015em]"
          >
            {title}
          </h2>
          {description ? (
            <p className="text-muted-foreground mt-1 max-w-[56ch] text-[14.5px] leading-[1.55]">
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
    <div className={cn("bg-card overflow-hidden rounded-lg border", className)}>{children}</div>
  );
}

export function SettingsRow({
  label,
  description,
  children,
  className,
}: {
  label: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 border-b px-5 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6",
        className,
      )}
    >
      <div className="min-w-0 sm:max-w-[320px]">
        <div className="text-[15px] font-medium">{label}</div>
        {description ? (
          <p className="text-muted-foreground mt-0.5 text-[13.5px] leading-[1.55]">{description}</p>
        ) : null}
      </div>
      {children ? (
        <div className="w-full min-w-0 sm:w-auto sm:shrink-0 sm:max-w-[300px]">{children}</div>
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
        "bg-secondary/60 inline-flex flex-wrap gap-1 rounded-lg border p-1",
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <label
            key={String(option.value)}
            className={cn(
              "relative inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md px-3 text-[13px] font-medium transition-colors motion-reduce:transition-none",
              "has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-2 has-[:focus-visible]:outline-none",
              selected
                ? "bg-card text-foreground shadow-sm ring-1 ring-black/5 dark:ring-white/10"
                : "text-muted-foreground hover:text-foreground",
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
                className="size-3 rounded-full border border-black/20 dark:border-white/25"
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
      className="focus-visible:ring-ring inline-flex min-h-11 min-w-11 items-center justify-end rounded-md focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative block h-6 w-11 rounded-full border transition-colors motion-reduce:transition-none",
          checked ? "bg-brand-accent border-brand-accent" : "bg-secondary border-input",
        )}
      >
        <span
          className={cn(
            "absolute top-[2px] left-[2px] size-[18px] rounded-full shadow-sm transition-transform motion-reduce:transition-none",
            checked ? "translate-x-5 bg-[#0d0d0d]" : "bg-white",
          )}
        />
      </span>
    </button>
  );
}
