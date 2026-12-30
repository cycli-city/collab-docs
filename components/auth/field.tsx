"use client";

import { Eye, EyeOff } from "lucide-react";
import { type ComponentProps, type KeyboardEvent, useId, useState } from "react";

import { cn } from "@/lib/cn";

/**
 * A labelled input whose error is announced and linked to it with aria-describedby. Password
 * fields get a show/hide button and a Caps Lock warning, the two things that most often turn
 * a right password into a "wrong" one.
 */
export function Field({
  label,
  error,
  hint,
  className,
  type,
  children,
  ...input
}: ComponentProps<"input"> & { label: string; error?: string; hint?: string; children?: React.ReactNode }) {
  const id = useId();
  const isPassword = type === "password";
  const [revealed, setRevealed] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const describedBy =
    [error && `${id}-error`, hint && `${id}-hint`, capsLock && `${id}-caps`].filter(Boolean).join(" ") || undefined;
  const watchCaps = (e: KeyboardEvent<HTMLInputElement>) => setCapsLock(e.getModifierState?.("CapsLock") ?? false);

  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          type={isPassword && revealed ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onKeyDown={isPassword ? watchCaps : undefined}
          onKeyUp={isPassword ? watchCaps : undefined}
          onBlur={() => setCapsLock(false)}
          className={cn(
            "block h-11 w-full rounded-none border bg-panel px-3.5 text-[15px] shadow-xs outline-none transition-all",
            "placeholder:text-ink-3 focus:border-accent focus:ring-4 focus:ring-accent/15",
            isPassword && "pr-11",
            error ? "border-bad" : "border-line-strong",
          )}
          {...input}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-pressed={revealed}
            aria-controls={id}
            className="absolute top-1/2 right-1.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-ink-3 transition-colors hover:bg-sunk hover:text-ink"
          >
            {revealed ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
            <span className="sr-only">{revealed ? "Hide" : "Show"} what you typed</span>
          </button>
        ) : null}
      </div>
      {capsLock ? (
        <p id={`${id}-caps`} className="mt-1.5 text-[13px] font-medium text-warn">
          Caps Lock is on.
        </p>
      ) : null}
      {children}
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
    <p role="alert" className="animate-pop rounded-xl border border-bad/30 bg-bad-soft px-3 py-2.5 text-sm text-bad">
      {message}
    </p>
  );
}

/** How guessable a new password looks: length first, then variety. Advice, not a rule. */
export function passwordStrength(password: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!password) return { score: 0, label: "" };
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  if (password.length < 8) score = Math.min(score, 1);
  const s = Math.max(1, score) as 1 | 2 | 3 | 4;
  return { score: s, label: ["", "Too easy to guess", "Okay", "Good", "Strong"][s]! };
}

export function StrengthMeter({ password }: { password: string }) {
  const { score, label } = passwordStrength(password);
  if (!score) return null;
  const color = ["", "var(--bad)", "var(--warn)", "var(--accent)", "var(--ok)"][score];
  return (
    <div className="mt-2" aria-live="polite">
      <div aria-hidden className="grid grid-cols-4 gap-1">
        {[1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="h-1.5 rounded-full transition-colors duration-300"
            style={{ background: i <= score ? color : "var(--line)" }}
          />
        ))}
      </div>
      <p className="mt-1 text-xs text-ink-3">Strength: {label}</p>
    </div>
  );
}
