import { type ComponentProps, useId } from "react";

import { cn } from "@/lib/cn";

/** A labelled input whose error is announced and linked to it with aria-describedby. */
export function Field({
  label,
  error,
  hint,
  className,
  ...input
}: ComponentProps<"input"> & { label: string; error?: string; hint?: string }) {
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "mt-1.5 block h-10 w-full rounded-lg border bg-panel px-3 text-[15px] shadow-xs outline-none transition-colors",
          "placeholder:text-ink-3 focus:border-accent focus:ring-2 focus:ring-accent/25",
          error ? "border-bad" : "border-line-strong",
        )}
        {...input}
      />
      {hint && !error ? (
        <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-ink-3">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-[13px] text-bad">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border border-bad/30 bg-bad-soft px-3 py-2.5 text-sm text-bad">
      {message}
    </p>
  );
}
