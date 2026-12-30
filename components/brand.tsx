import { cn } from "@/lib/cn";

/** The mark: a margin rule beside three lines of text, in the accent gradient. */
export function Mark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("bg-accent-gradient glow inline-flex size-7 items-center justify-center rounded-lg", className)}
    >
      <svg viewBox="0 0 32 32" className="size-full">
        <g fill="var(--on-accent)">
          <rect x="8" y="7" width="2.5" height="18" rx="1.25" />
          <rect x="14" y="9" width="11" height="2.5" rx="1.25" />
          <rect x="14" y="14.75" width="11" height="2.5" rx="1.25" opacity=".75" />
          <rect x="14" y="20.5" width="7" height="2.5" rx="1.25" opacity=".5" />
        </g>
      </svg>
    </span>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight text-ink", className)}>
      <Mark />
      Margin
    </span>
  );
}
