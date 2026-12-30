import {
  ArrowRight,
  FileUp,
  GitBranch,
  History,
  Lock,
  MessageSquare,
  Users,
  Sparkles,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { Scene } from "@/components/auth/auth-shell";
import { Wordmark } from "@/components/brand";
import { Reveal } from "@/components/marketing/reveal";
import { TextReveal } from "@/components/marketing/text-reveal";
import { AppearanceMenu } from "@/components/theme";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { currentUser } from "@/lib/server/session";

export const metadata: Metadata = {
  title: { absolute: "Margin — shared documents your team can trust" },
  description: "Write together, bring in your files, share with intent, and never lose a word.",
};

export default async function WelcomePage() {
  const user = await currentUser();
  const cta = user ? { href: "/", label: "Open your desk" } : { href: "/sign-in", label: "Try the live demo" };
  return (
    <div className="aurora min-h-dvh overflow-x-clip">
      <header className="glass sticky top-0 z-30 border-b border-line">
        <div className="shell flex h-16 items-center justify-between gap-4">
          <Link href="/welcome" aria-label="Margin, home" className="rounded-md">
            <Wordmark />
          </Link>
          <nav aria-label="Product" className="hidden items-center gap-8 text-[15px] text-ink-2 md:flex">
            <a href="#features" className="transition-colors hover:text-ink">Features</a>
            <a href="#trust" className="transition-colors hover:text-ink">Security</a>
            <a href="#how" className="transition-colors hover:text-ink">How it works</a>
          </nav>
          <div className="flex items-center gap-1.5">
            <AppearanceMenu />
            {!user ? (
              <Link href="/sign-in" className={buttonClass("ghost", "md", "hidden sm:inline-flex")}>
                Sign in
              </Link>
            ) : null}
            <Link href={cta.href} className={buttonClass("primary", "md")}>
              {cta.label}
            </Link>
          </div>
        </div>
      </header>

      <main id="main">
        {/* Hero, in the spirit of hardware product pages: quiet labels, one big line, one signal colour. */}
        <section className="shell relative pt-10 pb-20">
          <div aria-hidden className="mono-label flex justify-between gap-6 !text-[13px] !text-ink-2 sm:!text-sm">
            <span>
              margin
              <br />
              documents, engineered
            </span>
            <span className="hidden text-center sm:block">
              write · import · share
              <br />
              comment · restore · ask ai
            </span>
            <span className="text-right">
              v1.0 · 2026
              <br />
              live demo
            </span>
          </div>
          <Reveal className="mt-20 text-center sm:mt-28">
            <p className="inline-flex items-center gap-2.5 font-mono text-base text-ink-2">
              <span className="inline-flex size-7 items-center justify-center rounded-md border border-line-strong text-xs">M</span>
              margin
            </p>
            <TextReveal
              text="write together. lose nothing."
              className="mt-5 text-[2.8rem] leading-[0.95] font-black tracking-[-0.045em] lowercase sm:text-7xl lg:text-8xl"
            />
            <p className="mx-auto mt-6 max-w-2xl text-lg text-pretty text-ink-2 sm:text-xl">
              Shared documents with presence, conflict-safe saves, comments that stay put, and an AI that only ever
              suggests.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
              <a href="#features" className="text-lg font-medium text-accent-ink lowercase underline-offset-8 hover:underline">
                explore
              </a>
              <Link href={cta.href} className={buttonClass("primary", "md", "h-11 rounded-full px-6")}>
                {cta.label} <ArrowRight aria-hidden />
              </Link>
            </div>
          </Reveal>

          {/* Version history as a stepped bar: every session kept, the newest brightest. */}
          <Reveal delay={0.1} className="mt-20">
            <div className="mono-label mb-2 flex justify-between">
              <span>version history</span>
              <span>every session kept</span>
            </div>
            <div aria-hidden className="grid h-24 grid-cols-12 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)] sm:h-32">
              {Array.from({ length: 12 }, (_, i) => (
                <span
                  key={i}
                  className="wave-bar"
                  style={{ background: `color-mix(in oklab, var(--ink) ${6 + i * 7.5}%, var(--paper))`, animationDelay: `${i * 0.14}s` }}
                />
              ))}
            </div>
          </Reveal>

          {/* The editor's tools, laid out like a device panel. */}
          <Reveal delay={0.15} className="mt-6">
            <div aria-hidden className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-panel p-3 shadow-page [mask-image:linear-gradient(to_bottom,black_70%,transparent)]">
              {["B", "I", "U", "H1", "•", "1."].map((key) => (
                <span
                  key={key}
                  className="inline-flex size-12 items-center justify-center rounded-full border border-line-strong bg-sunk font-mono text-sm text-ink-2 shadow-[inset_0_-3px_0_rgb(0_0_0/0.15)]"
                >
                  {key}
                </span>
              ))}
              <span className="mx-1 h-8 w-px bg-line" />
              <span className="inline-flex h-12 items-center gap-2 rounded-full border border-line-strong bg-sunk px-4 font-mono text-[13px] text-ink-2">
                <MessageSquare className="size-4" /> comment
              </span>
              <span className="inline-flex h-12 items-center gap-2 rounded-full bg-accent px-4 font-mono text-[13px] font-semibold text-on-accent">
                <Sparkles className="size-4" /> ask ai
              </span>
              <span className="ml-auto hidden items-center gap-2 pr-2 font-mono text-[11px] text-ink-3 sm:inline-flex">
                <span className="size-2 rounded-full bg-ok [animation:pulse-dot_2s_ease-in-out_infinite]" /> saved
              </span>
            </div>
          </Reveal>
        </section>

        <section aria-label="The product in motion" className="shell hidden pb-10 lg:block">
          <Reveal className="mx-auto max-w-3xl">
            <div aria-hidden>
              <Scene />
            </div>
          </Reveal>
        </section>

        <div aria-hidden className="shell"><div className="h-px bg-gradient-to-r from-transparent via-line-strong to-transparent" /></div>

        {/* Features */}
        <section id="features" aria-labelledby="features-heading" className="shell scroll-mt-20 py-20">
          <Reveal>
            <p className="mono-label">features</p>
            <h2 id="features-heading" className="mt-3 max-w-2xl text-4xl font-extrabold tracking-[-0.035em] text-balance lowercase sm:text-5xl">
              Depth where it matters, not a hundred half-features.
            </h2>
          </Reveal>
          <div className="mt-12 grid gap-5 md:grid-cols-6">
            <Feature className="md:col-span-4" icon={<Users />} title="Write together, see who's there" delay={0}>
              Avatars show who has the document open and who&apos;s typing. When you pause, their changes appear on
              your screen within seconds.
              <Avatars />
            </Feature>
            <Feature className="md:col-span-2" icon={<GitBranch />} title="Never lose a word" delay={0.05}>
              Two people save at once? The second save is caught, not lost. You choose, and the other version stays in
              history.
            </Feature>
            <Feature className="md:col-span-2" icon={<MessageSquare />} title="Comments that stay put" delay={0.1}>
              Comments are anchored to the words themselves, so they move with the text and survive every edit.
            </Feature>
            <Feature className="md:col-span-2" icon={<Sparkles />} title="AI that suggests, you decide" delay={0.15}>
              Make it shorter, clearer, or fix the grammar, or summarise the whole document. Nothing changes until you
              accept.
            </Feature>
            <Feature className="md:col-span-2" icon={<History />} title="Every version, restorable" delay={0.2}>
              Each editing session is kept. Preview any of them and restore it, and even the restore can be undone.
            </Feature>
            <Feature className="md:col-span-3" icon={<FileUp />} title="Bring the files you have" delay={0.05}>
              Drop a .docx, .md or .txt anywhere. Headings, emphasis, lists and links carry over, and anything unsafe
              is stripped on the way in.
            </Feature>
            <Feature className="md:col-span-3" icon={<Lock />} title="Share with intent" delay={0.1}>
              Every document has one owner. Share by email as <b>Can edit</b> or <b>Can view</b>, and it&apos;s
              enforced by the server, not just hidden in the UI.
            </Feature>
          </div>
        </section>

        {/* Trust */}
        <section id="trust" aria-labelledby="trust-heading" className="scroll-mt-20 py-20">
          <div className="shell">
            <Reveal>
              <div className="glass relative overflow-hidden rounded-3xl border border-line p-8 sm:p-12">
                <span aria-hidden className="bg-accent-gradient absolute -top-24 -right-24 size-72 rounded-full opacity-20 blur-3xl" />
                <p className="mono-label">engineered like production</p>
                <h2 id="trust-heading" className="mt-3 max-w-2xl text-3xl font-extrabold tracking-[-0.035em] lowercase sm:text-5xl">
                  Security, privacy and quality aren&apos;t a later phase.
                </h2>
                <dl className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                  <Stat value="180+" label="automated tests, including every role against every action" />
                  <Stat value="AA" label="WCAG 2.2 accessibility, checked on every screen in light and dark" />
                  <Stat value="0" label="secrets in the browser: hashed sessions, strict CSP, server-side AI keys" />
                  <Stat value="404" label="for documents you can't open, so a guessed link reveals nothing" />
                </dl>
                <p className="mt-10 max-w-2xl text-sm text-ink-3">
                  Built with health teams in mind: the demo says not to store patient information, and the
                  architecture note covers what real health data would need.
                </p>
              </div>
            </Reveal>
          </div>
        </section>

        <div aria-hidden className="shell"><div className="h-px bg-gradient-to-r from-transparent via-line-strong to-transparent" /></div>

        {/* How it works */}
        <section id="how" aria-labelledby="how-heading" className="shell scroll-mt-20 py-20">
          <Reveal>
            <h2 id="how-heading" className="text-center text-4xl font-extrabold tracking-[-0.035em] lowercase sm:text-5xl">up and running in a minute</h2>
          </Reveal>
          <ol className="mt-12 grid gap-5 md:grid-cols-3">
            {[
              ["Sign in as a demo person", "Ava, Ben or Chloe: an owner, an editor and a viewer, one click each."],
              ["Write, import, comment", "Format with the toolbar or Markdown shortcuts. Select text to comment or ask the AI."],
              ["Share and watch it land", "Open the same document as two people and see presence, live updates and conflicts."],
            ].map(([title, body], i) => (
              <li key={title}>
                <Reveal delay={i * 0.08} className="h-full">
                <div className="h-full rounded-2xl border border-line bg-panel p-6 shadow-page">
                  <span className="bg-accent-gradient inline-flex size-9 items-center justify-center rounded-xl text-sm font-bold text-on-accent">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                  <p className="mt-1.5 text-ink-2">{body}</p>
                </div>
                </Reveal>
              </li>
            ))}
          </ol>
        </section>

        {/* Final call to action */}
        <section className="shell pb-24">
          <Reveal>
            <div className="bg-accent-gradient relative overflow-hidden rounded-3xl px-8 py-14 text-center text-on-accent sm:px-16">
              <h2 className="text-4xl font-extrabold tracking-[-0.035em] text-balance lowercase sm:text-5xl">see it for yourself.</h2>
              <p className="mx-auto mt-3 max-w-lg opacity-90">
                One click signs you in. Open a second window as someone else and watch it all work together.
              </p>
              <Link
                href={cta.href}
                className="mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-[var(--paper)] px-6 text-[15px] font-semibold text-ink shadow-xl transition-transform hover:-translate-y-0.5"
              >
                {cta.label} <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="shell flex flex-col items-center justify-between gap-3 py-8 text-sm text-ink-3 sm:flex-row">
          <Wordmark className="text-[15px]" />
          <p>A demo product. Don&apos;t store patient or other personal health information.</p>
        </div>
      </footer>
    </div>
  );
}

function Feature({
  icon,
  title,
  children,
  className,
  delay,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  className?: string;
  delay: number;
}) {
  return (
    <Reveal delay={delay} className={className}>
      <article className="group h-full rounded-2xl border border-line bg-panel p-6 shadow-page transition-all duration-300 hover:-translate-y-1 hover:glow">
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent-ink transition-transform duration-300 group-hover:scale-110 [&_svg]:size-5">
          {icon}
        </span>
        <h3 className="mt-4 text-lg font-semibold tracking-tight">{title}</h3>
        <div className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{children}</div>
      </article>
    </Reveal>
  );
}

function Avatars() {
  return (
    <div aria-hidden className="mt-6 flex items-center gap-3">
      <div className="flex -space-x-2">
        {[
          ["AP", "#4a6b12"],
          ["BO", "#7d3fb8"],
          ["CM", "#0d6b62"],
        ].map(([t, c]) => (
          <span key={t} className="inline-flex size-9 items-center justify-center rounded-full text-xs font-semibold text-white ring-2 ring-panel" style={{ background: c }}>
            {t}
          </span>
        ))}
      </div>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sunk px-2.5 py-1 text-xs text-ink-2">
        <span className="size-1.5 rounded-full bg-ok [animation:pulse-dot_2s_ease-in-out_infinite]" /> Ben is editing
      </span>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <dt className="sr-only">{label}</dt>
      <dd>
        <span className={cn("block font-mono text-5xl font-light tracking-tight text-accent-ink")}>{value}</span>
        <span className="mt-2 block text-sm text-ink-2">{label}</span>
      </dd>
    </div>
  );
}
