"use client";

import { Check, Copy, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { api, ApiError, redirectToSignIn } from "@/lib/client/api";

export type RewriteMode = "clearer" | "shorter" | "grammar";

export type AssistantRequest =
  | { kind: "rewrite"; mode: RewriteMode; original: string; /** The selection has bold, links or comments. */ formatted: boolean }
  | { kind: "summary" };

export const REWRITE_LABELS: Record<RewriteMode, string> = {
  clearer: "Make clearer",
  shorter: "Make shorter",
  grammar: "Fix spelling and grammar",
};

type Result = { kind: "rewrite"; text: string; remaining: number } | { kind: "summary"; points: string[]; remaining: number };

/**
 * Shows what the assistant suggests, and nothing changes until the person says so. A rewrite
 * can be edited before it replaces the selection; a summary can be copied or put at the top.
 */
export function AssistantDialog({
  request,
  documentId,
  canEdit,
  beforeSummary,
  onReplace,
  onInsertSummary,
  onClose,
}: {
  request: AssistantRequest | null;
  documentId: string;
  canEdit: boolean;
  /** Saves pending edits first, so the summary covers what's on screen. */
  beforeSummary: () => Promise<void>;
  onReplace: (text: string) => void;
  onInsertSummary: (points: string[]) => void;
  onClose: () => void;
}) {
  const title = request?.kind === "rewrite" ? REWRITE_LABELS[request.mode] : "Summary";
  return (
    <Dialog
      open={request !== null}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      size="lg"
      description={
        request?.kind === "rewrite"
          ? "A suggested rewrite of your selection. Edit it if you like; nothing changes until you replace."
          : "The main points of this document, as saved."
      }
    >
      {request ? (
        <AssistantBody
          request={request}
          documentId={documentId}
          canEdit={canEdit}
          beforeSummary={beforeSummary}
          onReplace={onReplace}
          onInsertSummary={onInsertSummary}
          onClose={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function AssistantBody({
  request,
  documentId,
  canEdit,
  beforeSummary,
  onReplace,
  onInsertSummary,
  onClose,
}: {
  request: AssistantRequest;
  documentId: string;
  canEdit: boolean;
  beforeSummary: () => Promise<void>;
  onReplace: (text: string) => void;
  onInsertSummary: (points: string[]) => void;
  onClose: () => void;
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [attempt, setAttempt] = useState(0);
  const suggestionId = useId();
  // The parent passes a new function each render; a ref keeps one request per opening.
  const save = useRef(beforeSummary);
  useEffect(() => {
    save.current = beforeSummary;
  });

  const run = useCallback(async (): Promise<Result> => {
    if (request.kind === "rewrite") {
      const data = await api<{ text: string; remaining: number }>(`/api/documents/${documentId}/assistant/rewrite`, {
        json: { mode: request.mode, text: request.original },
      });
      return { kind: "rewrite", ...data };
    }
    await save.current();
    const data = await api<{ points: string[]; remaining: number }>(`/api/documents/${documentId}/assistant/summary`, {
      method: "POST",
    });
    return { kind: "summary", ...data };
  }, [request, documentId]);

  useEffect(() => {
    let cancelled = false;
    run()
      .then((next) => {
        if (cancelled) return;
        setResult(next);
        if (next.kind === "rewrite") setDraft(next.text);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiError && e.status === 401) redirectToSignIn();
        setError(e instanceof ApiError ? e.message : "The writing assistant didn't answer. Try again.");
      });
    return () => {
      cancelled = true;
    };
  }, [run, attempt]);

  const retry = () => {
    setError(null);
    setResult(null);
    setAttempt((n) => n + 1);
  };

  async function copy(points: string[]) {
    try {
      await navigator.clipboard.writeText(points.map((p) => `- ${p}`).join("\n"));
      toast.success("Summary copied");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it instead.");
    }
  }

  return (
    <div className="flex min-h-0 flex-col">
      <div className="min-h-0 overflow-y-auto px-5 pb-4">
        {request.kind === "rewrite" ? (
          <div className="rounded-lg bg-sunk px-3 py-2.5">
            <p className="text-xs font-medium text-ink-3">Your selection</p>
            <p className="mt-1 line-clamp-4 text-sm text-ink-2">{request.original}</p>
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="mt-4 rounded-lg border border-bad/30 bg-bad-soft px-3 py-2.5 text-sm text-bad">
            {error}
          </div>
        ) : !result ? (
          <p role="status" className="mt-5 flex items-center gap-2 text-sm text-ink-2">
            <Loader2 aria-hidden className="size-4 animate-spin text-accent" />
            {request.kind === "rewrite" ? "Writing a suggestion…" : "Reading the document…"}
          </p>
        ) : result.kind === "rewrite" ? (
          <div className="mt-4">
            <label htmlFor={suggestionId} className="flex items-center gap-1.5 text-xs font-medium text-accent-ink">
              <Sparkles aria-hidden className="size-3.5" /> Suggestion
            </label>
            {request.kind === "rewrite" && request.formatted ? (
              <p className="mt-1 text-xs text-warn">
                Replacing uses plain text, so bold, links and comments in your selection won&apos;t carry over.
              </p>
            ) : null}
            <textarea
              id={suggestionId}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={Math.min(10, Math.max(3, Math.ceil(draft.length / 70)))}
              className="mt-1.5 block w-full resize-y rounded-lg border border-accent/40 bg-panel px-3 py-2 text-sm leading-relaxed outline-none focus:border-accent focus:ring-2 focus:ring-accent/25"
            />
          </div>
        ) : (
          <ul aria-label="Summary" className="mt-1 list-disc space-y-1.5 pl-5 text-[15px] marker:text-ink-3">
            {result.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        )}

        <p className="mt-4 text-xs text-ink-3">
          {request.kind === "rewrite" ? "Your selection was" : "The document's text was"} sent to Groq to write
          this. Margin doesn&apos;t store it. Check suggestions before you use them.
          {result ? ` ${result.remaining} assistant requests left today.` : ""}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3.5">
        {error ? (
          <Button onClick={retry}>
            <RefreshCw aria-hidden /> Try again
          </Button>
        ) : null}
        {result?.kind === "rewrite" ? (
          <>
            <Button onClick={onClose}>Discard</Button>
            <Button variant="primary" disabled={!draft.trim()} onClick={() => onReplace(draft.trim())}>
              <Check aria-hidden /> Replace selection
            </Button>
          </>
        ) : result?.kind === "summary" ? (
          <>
            <Button onClick={() => void copy(result.points)}>
              <Copy aria-hidden /> Copy
            </Button>
            {canEdit ? (
              <Button variant="primary" onClick={() => onInsertSummary(result.points)}>
                Insert at top
              </Button>
            ) : (
              <Button variant="primary" onClick={onClose}>
                Done
              </Button>
            )}
          </>
        ) : (
          <Button onClick={onClose}>Cancel</Button>
        )}
      </div>
    </div>
  );
}
