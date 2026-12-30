"use client";

import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ConflictDetails } from "@/lib/server/documents";

/**
 * Shown when someone else saved while this person was editing. Nothing has been overwritten:
 * the server refused the stale save. The person decides; keeping theirs over the other's still
 * leaves the other version in history.
 */
export function ConflictBanner({
  conflict,
  onKeepMine,
  onUseTheirs,
}: {
  conflict: ConflictDetails;
  onKeepMine: () => void;
  onUseTheirs: () => void;
}) {
  const who = conflict.updatedBy?.name ?? "Someone";
  return (
    <div
      role="alert"
      className="mb-4 flex flex-col gap-3 rounded-xl border border-warn/30 bg-warn-soft px-4 py-3.5 sm:flex-row sm:items-center"
      data-print="hide"
    >
      <AlertTriangle aria-hidden className="hidden size-5 shrink-0 text-warn sm:block" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-ink">{who} saved changes while you were editing.</p>
        <p className="mt-0.5 text-ink-2">
          Your latest edits aren&apos;t saved yet. Keep yours ({who}&apos;s stay in version history), or switch to theirs and
          drop your unsaved edits.
        </p>
      </div>
      <div className="flex shrink-0 gap-2">
        <Button size="sm" onClick={onUseTheirs}>
          Use {who}&apos;s version
        </Button>
        <Button size="sm" variant="primary" onClick={onKeepMine}>
          Keep mine
        </Button>
      </div>
    </div>
  );
}
