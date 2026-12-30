import { FileUp, History, Users } from "lucide-react";
import type { ReactNode } from "react";

import { Wordmark } from "@/components/brand";

/** The two-column frame shared by sign-in and sign-up. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="grid min-h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="relative hidden overflow-hidden border-r border-line bg-canvas lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Wordmark />
        <div className="max-w-md">
          <h1 className="text-[2.6rem] leading-[1.08] font-semibold tracking-tight text-balance">
            Shared documents your team can trust.
          </h1>
          <p className="mt-4 text-lg text-ink-2">
            Write together, bring in files you already have, and never lose a change to someone else&apos;s save.
          </p>
          <ul className="mt-10 space-y-5 text-[15px]">
            <Point icon={<Users />} title="Clear access">
              Every document has an owner. Share it with people who can edit, or only view.
            </Point>
            <Point icon={<History />} title="Nothing gets lost">
              Edits save as you type, and every version can be restored.
            </Point>
            <Point icon={<FileUp />} title="Bring your files">
              Import Word, Markdown and text files as documents you can edit.
            </Point>
          </ul>
        </div>
        <p className="text-sm text-ink-3">A demo product. Don&apos;t store patient or other personal health information.</p>
      </section>
      <section className="flex min-h-dvh flex-col px-5 py-8 sm:px-10 lg:justify-center lg:px-16">
        <div className="lg:hidden">
          <Wordmark />
        </div>
        <div className="mx-auto w-full max-w-sm flex-1 pt-10 lg:flex-none lg:pt-0">{children}</div>
      </section>
    </main>
  );
}

function Point({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3.5">
      <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-panel text-accent shadow-sm ring-1 ring-line [&_svg]:size-4">
        {icon}
      </span>
      <span>
        <span className="block font-medium">{title}</span>
        <span className="text-ink-2">{children}</span>
      </span>
    </li>
  );
}
