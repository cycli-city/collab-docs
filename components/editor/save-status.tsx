"use client";

import { AlertTriangle, Check, CloudOff, Loader2 } from "lucide-react";
import { useState } from "react";

import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";
import type { AutosaveState } from "@/lib/client/autosave";
import { clockTime } from "@/lib/format";

const PROBLEMS = new Set<AutosaveState["status"]>(["retrying", "failed", "conflict"]);

/**
 * Always visible, so "is my work safe?" never needs asking. Only problems are announced to
 * screen readers; announcing every save would talk over the person typing.
 */
export function SaveStatus({ state, onRetry }: { state: AutosaveState; onRetry: () => void }) {
  // Remember whether the last status was a problem, to announce the recovery once it's fixed.
  // (Updating state while rendering is React's pattern for values derived from a change.)
  const [previous, setPrevious] = useState(state.status);
  const [recovered, setRecovered] = useState(false);
  if (state.status !== previous) {
    setPrevious(state.status);
    setRecovered(state.status === "saved" && PROBLEMS.has(previous));
  }
  const announcement =
    state.status === "retrying"
      ? "Changes not saved yet. Retrying."
      : state.status === "failed"
        ? `Changes not saved. ${state.message ?? ""}`
        : state.status === "conflict"
          ? "Changes not saved: someone else saved first."
          : recovered
            ? "All changes saved."
            : "";

  const savedAt = state.lastSavedAt ? `Saved at ${clockTime(state.lastSavedAt)}` : "Saved";

  let body;
  switch (state.status) {
    case "saved":
      body = (
        <Tooltip label={savedAt}>
          <span tabIndex={0} className="inline-flex items-center gap-1.5 rounded text-ink-3">
            <Check aria-hidden className="size-3.5" /> Saved
          </span>
        </Tooltip>
      );
      break;
    case "pending":
    case "saving":
      body = (
        <span className="inline-flex items-center gap-1.5 text-ink-3">
          <Loader2 aria-hidden className="size-3.5 animate-spin" /> Saving…
        </span>
      );
      break;
    case "retrying":
      body = (
        <span className="inline-flex items-center gap-1.5 text-warn">
          <CloudOff aria-hidden className="size-3.5" />
          <span>Offline, retrying</span>
          <button type="button" onClick={onRetry} className="font-medium underline underline-offset-2">
            Retry now
          </button>
        </span>
      );
      break;
    case "conflict":
      body = (
        <span className="inline-flex items-center gap-1.5 text-warn">
          <AlertTriangle aria-hidden className="size-3.5" /> Not saved
        </span>
      );
      break;
    case "failed":
      body = (
        <span className="inline-flex items-center gap-1.5 text-bad">
          <AlertTriangle aria-hidden className="size-3.5" />
          <span>Not saved</span>
          <button type="button" onClick={onRetry} className="font-medium underline underline-offset-2">
            Try again
          </button>
        </span>
      );
  }

  return (
    <div className={cn("text-[13px] whitespace-nowrap")} data-save-status={state.status}>
      {body}
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}
