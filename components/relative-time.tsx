"use client";

import { useEffect, useState } from "react";

import { fullDate, timeAgo } from "@/lib/format";

/**
 * "5 minutes ago" that stays true while the page is open. The server's render can differ by
 * a few seconds from the browser's, so the text itself is allowed to differ on hydration.
 */
export function RelativeTime({ iso, className }: { iso: string; className?: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <time dateTime={iso} title={fullDate(iso)} className={className} suppressHydrationWarning>
      {timeAgo(iso, now)}
    </time>
  );
}
