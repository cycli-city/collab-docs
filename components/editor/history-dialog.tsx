"use client";

import { EditorContent, useEditor } from "@tiptap/react";
import { FileUp, History, Loader2, PenLine, RotateCcw } from "lucide-react";
import { Fragment, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { api, ApiError, redirectToSignIn } from "@/lib/client/api";
import { cn } from "@/lib/cn";
import type { DocContent } from "@/lib/editor/content";
import { documentExtensions } from "@/lib/editor/extensions";
import { clockTime, dayLabel, fullDate } from "@/lib/format";
import type { VersionSummary } from "@/lib/server/versions";

type Version = VersionSummary & { content: DocContent };

function describe(version: VersionSummary): string {
  if (version.reason === "import") return `Imported from ${version.detail ?? "a file"}`;
  if (version.reason === "restore") return version.detail ? `Restored the version from ${fullDate(version.detail)}` : "Restored a version";
  return "Edited";
}

const ICON = { edit: PenLine, import: FileUp, restore: RotateCcw } as const;

/**
 * Version history: one entry per editing session, newest first. Picking one previews it; a
 * restore makes it the current text as a new version, so a restore can be undone too.
 */
type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  documentId: string;
  canRestore: boolean;
  /** Saves anything pending first, so the text being replaced is in history. */
  beforeRestore: () => Promise<void>;
  onRestored: (result: { revision: number; content: DocContent }, version: VersionSummary) => void;
};

export function HistoryDialog(props: Props) {
  return (
    <Dialog
      open={props.open}
      onOpenChange={props.onOpenChange}
      title="Version history"
      size="xl"
      description="Each entry is one person's editing session. Restoring a version keeps everything after it in history."
    >
      {/* Mounted only while open, so the list is fetched fresh each time. */}
      {props.open ? <HistoryBody {...props} /> : null}
    </Dialog>
  );
}

function messageOf(e: unknown, fallback: string): string {
  if (e instanceof ApiError && e.status === 401) redirectToSignIn();
  return e instanceof ApiError ? e.message : fallback;
}

function HistoryBody({ onOpenChange, documentId, canRestore, beforeRestore, onRestored }: Props) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [selected, setSelected] = useState<Version | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const preview = useEditor({
    extensions: documentExtensions,
    editable: false,
    immediatelyRender: false,
    editorProps: { attributes: { class: "doc", "aria-label": "Preview of the selected version" } },
  });

  const select = useCallback(
    async (id: string) => {
      setLoadingId(id);
      try {
        const version = await api<Version>(`/api/documents/${documentId}/versions/${id}`);
        setSelected(version);
      } catch (e) {
        toast.error(messageOf(e, "Couldn't open that version."));
      } finally {
        setLoadingId(null);
      }
    },
    [documentId],
  );

  useEffect(() => {
    let cancelled = false;
    api<VersionSummary[]>(`/api/documents/${documentId}/versions`)
      .then((list) => {
        if (cancelled) return;
        setVersions(list);
        if (list[0]) void select(list[0].id);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(messageOf(e, "Couldn't load the history."));
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, select]);

  useEffect(() => {
    if (preview && selected) preview.commands.setContent(selected.content, { emitUpdate: false });
  }, [preview, selected]);

  async function restore() {
    if (!selected) return;
    setRestoring(true);
    try {
      await beforeRestore();
      const result = await api<{ revision: number; content: DocContent }>(
        `/api/documents/${documentId}/versions/${selected.id}/restore`,
        { method: "POST" },
      );
      onRestored(result, selected);
      onOpenChange(false);
    } catch (e) {
      toast.error(messageOf(e, "Couldn't restore that version. Try again."));
    } finally {
      setRestoring(false);
    }
  }

  const current = versions?.[0]?.id;

  return (
    <div className="flex min-h-0 flex-1 flex-col border-t border-line sm:flex-row">
        <nav aria-label="Versions" className="max-h-56 shrink-0 overflow-y-auto border-b border-line p-2 sm:max-h-none sm:w-72 sm:border-r sm:border-b-0">
          {error ? (
            <p role="alert" className="p-3 text-sm text-bad">{error}</p>
          ) : !versions ? (
            <p className="flex items-center gap-2 p-3 text-sm text-ink-3">
              <Loader2 aria-hidden className="size-4 animate-spin" /> Loading history…
            </p>
          ) : versions.length === 0 ? (
            <p className="p-3 text-sm text-ink-3">
              No versions yet. History starts with the first saved edit.
            </p>
          ) : (
            <ol className="space-y-0.5">
              {versions.map((version, i) => {
                const Icon = ICON[version.reason];
                const day = dayLabel(version.savedAt);
                const showDay = i === 0 || dayLabel(versions[i - 1]!.savedAt) !== day;
                return (
                  <Fragment key={version.id}>
                    {showDay ? (
                      <li aria-hidden className="px-2.5 pt-3 pb-1 text-xs font-semibold tracking-wide text-ink-3 uppercase first:pt-1">
                        {day}
                      </li>
                    ) : null}
                    <li>
                      <button
                        type="button"
                        onClick={() => void select(version.id)}
                        aria-current={selected?.id === version.id ? "true" : undefined}
                        className={cn(
                          "flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-sunk",
                          selected?.id === version.id && "bg-accent-soft hover:bg-accent-soft",
                        )}
                      >
                        <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-3" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 text-sm font-medium">
                            {day === "Today" || day === "Yesterday" ? clockTime(version.savedAt) : `${day}, ${clockTime(version.savedAt)}`}
                            {version.id === current ? (
                              <span className="rounded-full bg-panel px-1.5 py-px text-[11px] font-medium text-accent-ink ring-1 ring-accent/30">
                                Current
                              </span>
                            ) : null}
                          </span>
                          <span className="block truncate text-[13px] text-ink-2">
                            {describe(version)}
                            {version.author ? ` · ${version.author.name}` : ""}
                          </span>
                        </span>
                        {loadingId === version.id ? <Loader2 aria-hidden className="size-4 animate-spin text-ink-3" /> : null}
                      </button>
                    </li>
                  </Fragment>
                );
              })}
            </ol>
          )}
        </nav>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas">
          {/* Focusable so keyboard users can scroll a long version, as WCAG 2.1.1 asks. */}
          <div tabIndex={0} role="region" aria-label="Selected version" className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-8">
            {selected ? (
              <article className="mx-auto max-w-2xl rounded-xl bg-panel px-6 py-8 shadow-page sm:px-10">
                <h2 className="mb-6 text-2xl font-semibold tracking-tight">{selected.title}</h2>
                <EditorContent editor={preview} />
              </article>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-ink-3">
                <History aria-hidden className="mr-2 size-4" /> Pick a version to preview it.
              </div>
            )}
          </div>
          {selected && canRestore && selected.id !== current ? (
            <div className="flex items-center justify-between gap-3 border-t border-line bg-panel px-5 py-3">
              <p className="text-[13px] text-ink-2">The current text stays in history if you restore this.</p>
              <Button variant="primary" onClick={() => void restore()} disabled={restoring}>
                {restoring ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
                Restore this version
              </Button>
            </div>
          ) : null}
        </div>
    </div>
  );
}
