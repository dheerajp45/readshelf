import { CircleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Label + input + optional hint, wired for accessibility. */
export function Field({
  id,
  label,
  hint,
  action,
  className,
  ...input
}: React.ComponentProps<typeof Input> & {
  id: string;
  label: string;
  hint?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <div className="flex items-baseline justify-between">
        <Label htmlFor={id}>{label}</Label>
        {action}
      </div>
      <Input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className="h-9" {...input} />
      {hint ? (
        <p id={`${id}-hint`} className="text-[13px] text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) {return null;}
  return (
    <p role="alert" className="flex items-start gap-2 rounded-md bg-destructive/8 px-3 py-2 text-sm text-destructive">
      <CircleAlert className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </p>
  );
}

export function PageTitle({ title, description }: { title: string; description?: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="font-serif text-[28px] leading-tight font-medium">{title}</h1>
      {description ? <p className="mt-2 text-muted-foreground">{description}</p> : null}
    </div>
  );
}
