import { cn } from "@/lib/cn";

/** The mark: a margin rule beside three lines of text. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <rect width="32" height="32" rx="8" className="fill-accent" />
      <g className="fill-on-accent">
        <rect x="8" y="7" width="2.5" height="18" rx="1.25" />
        <rect x="14" y="9" width="11" height="2.5" rx="1.25" />
        <rect x="14" y="14.75" width="11" height="2.5" rx="1.25" opacity=".75" />
        <rect x="14" y="20.5" width="7" height="2.5" rx="1.25" opacity=".5" />
      </g>
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[17px] font-semibold tracking-tight", className)}>
      <Mark />
      Margin
    </span>
  );
}
