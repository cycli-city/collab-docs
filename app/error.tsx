"use client";

import Link from "next/link";

import { Button, buttonClass } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="shell flex min-h-dvh flex-col items-center justify-center text-center">
      <h1 className="text-2xl font-semibold tracking-tight">Something went wrong on our side</h1>
      <p className="mt-2 max-w-md text-ink-2">
        Nothing you saved is lost. Try again, and if it keeps happening, come back in a few minutes.
      </p>
      <div className="mt-6 flex gap-2">
        <Button onClick={reset}>Try again</Button>
        <Link href="/" className={buttonClass("primary")}>
          Go to your documents
        </Link>
      </div>
    </main>
  );
}
