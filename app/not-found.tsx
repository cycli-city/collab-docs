import Link from "next/link";

import { buttonClass } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="shell flex min-h-dvh flex-col items-center justify-center text-center">
      <p className="text-sm font-medium text-ink-3">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">There&apos;s no page here</h1>
      <p className="mt-2 text-ink-2">The link may be mistyped, or the page has moved.</p>
      <Link href="/" className={buttonClass("primary", "md", "mt-6")}>
        Go to your documents
      </Link>
    </main>
  );
}
