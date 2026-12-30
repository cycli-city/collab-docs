import { Check, MessageSquare, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

import { Wordmark } from "@/components/brand";

/**
 * Sign-in and sign-up. The right side is the product in motion, not a feature list: a page
 * where a collaborator types, a comment lands, the assistant suggests, and it all saves.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="aurora grid min-h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <section className="relative z-10 flex min-h-dvh flex-col px-5 py-8 sm:px-10 lg:px-16">
        <Wordmark />
        <div className="mx-auto w-full max-w-sm flex-1 pt-10 lg:flex lg:flex-col lg:justify-center lg:pt-0">
          <div className="glass animate-pop rounded-3xl border border-line p-6 shadow-2xl sm:p-8">{children}</div>
        </div>
        <p className="mt-8 text-center text-xs text-ink-3 lg:text-left">
          A demo product. Don&apos;t store patient or other personal health information.
        </p>
      </section>
      <section aria-hidden className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-center lg:px-12">
        <h2 className="max-w-lg text-[3.2rem] leading-[1.02] font-semibold tracking-tight">
          Write together.
          <br />
          <span className="text-gradient">Never lose a word.</span>
        </h2>
        <Scene />
      </section>
    </main>
  );
}

/** A looping vignette of one moment of collaboration. Decorative; hidden from screen readers. */
export function Scene() {
  return (
    <div className="scene relative mt-12 h-[26rem] [perspective:1400px]">
      <div className="scene-page absolute top-0 left-6 w-[30rem] rounded-2xl border border-line bg-panel p-8 shadow-page">
        <div className="flex items-center justify-between">
          <span className="h-3 w-40 rounded-full bg-ink/80" />
          <span className="scene-saved inline-flex items-center gap-1 text-[11px] text-ink-3">
            <Check className="size-3" />
            <span className="scene-saved-text" />
          </span>
        </div>
        <div className="mt-6 space-y-3">
          <span className="block h-2.5 w-[92%] rounded-full bg-ink-3/40" />
          <span className="block h-2.5 w-[84%] rounded-full bg-ink-3/40" />
          <span className="flex items-center gap-1.5">
            <span className="block h-2.5 w-[30%] rounded-full bg-ink-3/40" />
            <span className="scene-highlight block h-2.5 w-[26%] rounded-full" />
            <span className="block h-2.5 w-[22%] rounded-full bg-ink-3/40" />
          </span>
          <span className="block h-2.5 w-[70%] rounded-full bg-ink-3/40" />
          <span className="relative flex h-5 items-center">
            <span className="scene-typed block h-2.5 rounded-full bg-accent/70" />
            <span className="relative ml-0.5 h-5 w-0.5">
              {/* Only the bar blinks; the name label stays fully opaque, so it stays legible. */}
              <span className="scene-cursor absolute inset-0 bg-[#7d3fb8]" />
              <span className="absolute -top-5 left-0 rounded-md rounded-bl-none bg-[#7d3fb8] px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white">
                Ben
              </span>
            </span>
          </span>
          <span className="block h-2.5 w-[60%] rounded-full bg-ink-3/40" />
        </div>
        <div className="mt-8 flex -space-x-2">
          {[
            ["AP", "#0d6b62"],
            ["BO", "#7d3fb8"],
            ["CM", "#3a56c9"],
          ].map(([initials, color], i) => (
            <span
              key={initials}
              className="scene-avatar inline-flex size-8 items-center justify-center rounded-full text-[11px] font-semibold text-white ring-2 ring-panel"
              style={{ background: color, animationDelay: `${0.3 + i * 0.25}s` }}
            >
              {initials}
            </span>
          ))}
        </div>
      </div>
      <div className="scene-comment absolute top-28 left-[27rem] w-60 rounded-2xl border border-line bg-panel p-3.5 shadow-2xl">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-2">
          <MessageSquare className="size-3.5 text-[var(--comment-line)]" /> Chloe
        </p>
        <p className="mt-1 text-[13px] leading-snug">Is March realistic with the accessibility fixes?</p>
      </div>
      <div className="scene-ai glow absolute top-64 left-[22rem] w-64 rounded-2xl border border-accent/40 bg-panel p-3.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-accent-ink">
          <Sparkles className="size-3.5" /> Make shorter
        </p>
        <p className="mt-1 text-[13px] leading-snug text-ink-2">
          41 words → <span className="font-semibold text-ink">25 words</span>, every fact kept.
        </p>
        <span className="mt-2.5 inline-flex rounded-lg bg-accent-gradient px-2.5 py-1 text-[11px] font-semibold text-on-accent">
          Replace selection
        </span>
      </div>
    </div>
  );
}
