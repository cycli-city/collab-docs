"use client";

import { Placeholder } from "@tiptap/extensions";
import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import {
  ArrowLeft,
  Download,
  Eye,
  History,
  LogOut,
  MoreHorizontal,
  Printer,
  Trash2,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { RoleBadge } from "@/components/people";
import { RelativeTime } from "@/components/relative-time";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Tooltip } from "@/components/ui/tooltip";
import { useUser } from "@/components/user-context";
import { api, ApiError, redirectToSignIn } from "@/lib/client/api";
import type { DocContent } from "@/lib/editor/content";
import { documentExtensions } from "@/lib/editor/extensions";
import { clockTime, plural } from "@/lib/format";
import { can } from "@/lib/access-rules";
import type { DocumentDetail } from "@/lib/server/documents";
import type { PresenceSnapshot } from "@/lib/server/presence";

import { ConflictBanner } from "./conflict-banner";
import { HistoryDialog } from "./history-dialog";
import { PresenceStack } from "./presence-stack";
import { SaveStatus } from "./save-status";
import { ShareDialog } from "./share-dialog";
import { TitleField, type TitleFieldHandle } from "./title-field";
import { EditorToolbar } from "./toolbar";
import { useAutosave } from "./use-autosave";
import { usePresence } from "./use-presence";

/** Counted as "editing" for others for this long after the last keystroke. */
const EDITING_WINDOW_MS = 15_000;

export function DocumentEditor({ initial, isNew }: { initial: DocumentDetail; isNew: boolean }) {
  const me = useUser();
  const router = useRouter();
  const canEdit = can(initial.role, "edit");
  const [title, setTitle] = useState(initial.title);
  const [lastEdit, setLastEdit] = useState({ at: initial.updatedAt, by: initial.updatedBy?.name ?? null });
  const [remoteNote, setRemoteNote] = useState<string | null>(null);
  const [words, setWords] = useState(0);
  const [dialog, setDialog] = useState<"share" | "history" | "delete" | "leave" | null>(null);
  const [lostAccess, setLostAccess] = useState<string | null>(null);
  const titleRef = useRef<TitleFieldHandle>(null);
  const lastKeystroke = useRef(0);
  const reloading = useRef(false);
  /** Set when Enter in the title comes before the editor exists; honoured once it does. */
  const focusWhenReady = useRef(false);

  const { autosave, state } = useAutosave(initial.id, initial);

  const editor = useEditor({
    extensions: [
      ...documentExtensions,
      Placeholder.configure({
        placeholder: canEdit ? "Start writing. Type # and a space for a heading, or - for a list." : "",
      }),
    ],
    content: initial.content,
    editable: canEdit,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "doc min-h-[55vh] outline-none",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "Document text",
        ...(canEdit ? {} : { "aria-readonly": "true" }),
      },
    },
    onCreate: ({ editor: e }) => {
      setWords(countWords(e.state.doc.textBetween(0, e.state.doc.content.size, " ", " ")));
      if (focusWhenReady.current) {
        focusWhenReady.current = false;
        focusStart(e);
      }
    },
    onUpdate: ({ editor: e, transaction }) => {
      setWords(countWords(e.state.doc.textBetween(0, e.state.doc.content.size, " ", " ")));
      // Content set from the server (reloads, restores) is already saved.
      if (transaction.getMeta("fromServer")) return;
      lastKeystroke.current = Date.now();
      setRemoteNote(null);
      autosave.change(e.getJSON() as DocContent);
    },
  });

  /** Replaces the text with what the server has, keeping the cursor roughly where it was. */
  const showServerContent = useCallback(
    (content: DocContent) => {
      if (!editor) return;
      const { from, to } = editor.state.selection;
      editor
        .chain()
        .command(({ tr }) => {
          tr.setMeta("fromServer", true);
          tr.setMeta("addToHistory", false);
          return true;
        })
        .setContent(content, { emitUpdate: false })
        .run();
      const size = editor.state.doc.content.size;
      if (editor.isFocused) editor.commands.setTextSelection({ from: Math.min(from, size), to: Math.min(to, size) });
      setWords(countWords(editor.state.doc.textBetween(0, size, " ", " ")));
    },
    [editor],
  );

  // Someone else saved and this editor holds nothing unsaved: load their version.
  const onSnapshot = useCallback(
    async (snapshot: PresenceSnapshot) => {
      if (!titleRef.current?.isEditing() && snapshot.title !== title) {
        titleRef.current?.setFromServer(snapshot.title, snapshot.updatedAt);
      }
      if (snapshot.revision <= autosave.snapshot.revision || autosave.hasUnsavedChanges || reloading.current) return;
      reloading.current = true;
      try {
        const latest = await api<DocumentDetail>(`/api/documents/${initial.id}`);
        // Typing may have started while the request was out; don't replace fresh edits.
        if (autosave.hasUnsavedChanges || latest.revision <= autosave.snapshot.revision) return;
        showServerContent(latest.content);
        autosave.acceptServer(latest.revision, latest.updatedAt);
        setLastEdit({ at: latest.updatedAt, by: latest.updatedBy?.name ?? null });
        if (latest.updatedBy && latest.updatedBy.name !== me.name) {
          setRemoteNote(`Showing ${latest.updatedBy.name}'s latest changes`);
        }
      } catch {
        // The next check-in will try again.
      } finally {
        reloading.current = false;
      }
    },
    [autosave, initial.id, me.name, showServerContent, title],
  );

  const people = usePresence(
    initial.id,
    () => (canEdit && Date.now() - lastKeystroke.current < EDITING_WINDOW_MS ? "editing" : "viewing"),
    (snapshot) => void onSnapshot(snapshot),
    (message) => setLostAccess(message),
  );

  useEffect(() => {
    document.title = `${title || "Untitled document"} · Margin`;
  }, [title]);

  useEffect(() => {
    if (isNew) titleRef.current?.focus();
  }, [isNew]);

  // Ctrl/Cmd+S saves now instead of opening the browser's "save page" dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!canEdit) return;
        void autosave.flush().then(() => {
          if (autosave.snapshot.status === "saved") toast.success("All changes saved");
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [autosave, canEdit]);

  // Losing edit access mid-session (the owner changed the role) makes the editor read-only.
  useEffect(() => {
    if (state.status === "failed" && state.message?.includes("not edit")) editor?.setEditable(false);
  }, [state.status, state.message, editor]);

  // "Last edited" is the newer of what the server last told us and our own latest save.
  const shownEdit =
    state.lastSavedAt && state.lastSavedAt > lastEdit.at ? { at: state.lastSavedAt, by: me.name } : lastEdit;

  function useTheirs() {
    const conflict = autosave.snapshot.conflict;
    if (!conflict) return;
    showServerContent(conflict.content);
    autosave.acceptServer(conflict.revision, conflict.updatedAt);
    setLastEdit({ at: conflict.updatedAt, by: conflict.updatedBy?.name ?? null });
  }

  async function removeDocument() {
    try {
      if (dialog === "delete") await api(`/api/documents/${initial.id}`, { method: "DELETE" });
      else await api(`/api/documents/${initial.id}/access/${me.id}`, { method: "DELETE" });
      autosave.dispose();
      toast.success(dialog === "delete" ? `Deleted “${title}”` : `You left “${title}”`);
      router.replace("/");
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return redirectToSignIn();
      toast.error(e instanceof ApiError ? e.message : "That didn't work. Try again.");
      throw e;
    }
  }

  if (lostAccess) {
    return (
      <main id="main" className="shell flex min-h-dvh flex-col items-center justify-center text-center">
        <h1 className="text-xl font-semibold">You no longer have access to this document</h1>
        <p className="mt-2 max-w-md text-ink-2">{lostAccess}</p>
        <Link href="/" className="mt-6 font-medium text-accent-ink underline underline-offset-4">
          Back to your documents
        </Link>
      </main>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-panel" data-print="hide">
        <div className="flex h-14 items-center gap-2 px-2 sm:gap-3 sm:px-4">
          <Tooltip label="All documents">
            <Link
              href="/"
              aria-label="Back to all documents"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-2 hover:bg-sunk hover:text-ink"
            >
              <ArrowLeft aria-hidden className="size-[18px]" />
            </Link>
          </Tooltip>
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <div className="min-w-0 flex-1 sm:max-w-xl">
              <TitleField
                ref={titleRef}
                documentId={initial.id}
                initial={initial.title}
                initialUpdatedAt={initial.updatedAt}
                editable={canEdit}
                onChange={setTitle}
                onDone={() => {
                  if (!editor) {
                    focusWhenReady.current = true;
                    return;
                  }
                  focusStart(editor);
                }}
              />
            </div>
            {initial.role !== "owner" ? <RoleBadge role={initial.role} className="hidden sm:inline-flex" /> : null}
            {canEdit ? (
              <div className="hidden md:block">
                <SaveStatus state={state} onRetry={() => (state.status === "failed" ? autosave.retry() : void autosave.flush())} />
              </div>
            ) : null}
          </div>
          <PresenceStack people={people} />
          <Button variant={initial.role === "owner" ? "primary" : "secondary"} onClick={() => setDialog("share")} className="max-sm:px-2.5">
            <UserPlus aria-hidden />
            <span className="max-sm:sr-only">Share</span>
          </Button>
          <Menu>
            <MenuTrigger
              aria-label="Document actions"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-2 hover:bg-sunk hover:text-ink data-[state=open]:bg-sunk"
            >
              <MoreHorizontal aria-hidden className="size-[18px]" />
            </MenuTrigger>
            <MenuContent>
              <MenuItem onSelect={() => setDialog("history")}>
                <History aria-hidden /> Version history
              </MenuItem>
              <MenuItem asChild>
                <a href={`/api/documents/${initial.id}/export?format=md`} download>
                  <Download aria-hidden /> Download as Markdown
                </a>
              </MenuItem>
              <MenuItem onSelect={() => setTimeout(() => window.print(), 50)}>
                <Printer aria-hidden /> Print or save as PDF
              </MenuItem>
              <MenuSeparator />
              {initial.role === "owner" ? (
                <MenuItem danger onSelect={() => setDialog("delete")}>
                  <Trash2 aria-hidden /> Delete document
                </MenuItem>
              ) : (
                <MenuItem danger onSelect={() => setDialog("leave")}>
                  <LogOut aria-hidden /> Remove from my documents
                </MenuItem>
              )}
            </MenuContent>
          </Menu>
        </div>
        {canEdit && editor ? (
          <div className="border-t border-line">
            <EditorToolbar editor={editor} />
          </div>
        ) : null}
      </header>

      <main id="main" className="flex-1 px-2 py-4 sm:px-6 sm:py-10">
        <div className="mx-auto w-full max-w-[52rem]">
          {canEdit ? (
            <div className="mb-3 flex justify-end md:hidden" data-print="hide">
              <SaveStatus state={state} onRetry={() => (state.status === "failed" ? autosave.retry() : void autosave.flush())} />
            </div>
          ) : (
            <p
              className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-panel px-4 py-3 text-sm text-ink-2"
              data-print="hide"
            >
              <Eye aria-hidden className="size-4 shrink-0 text-ink-3" />
              You can view this document. Ask {initial.owner.name} if you need to edit it.
            </p>
          )}
          {state.status === "conflict" && state.conflict ? (
            <ConflictBanner conflict={state.conflict} onKeepMine={() => autosave.keepMine()} onUseTheirs={useTheirs} />
          ) : null}
          {state.status === "failed" && state.message ? (
            <p role="alert" className="mb-4 rounded-xl border border-bad/30 bg-bad-soft px-4 py-3 text-sm text-bad" data-print="hide">
              {state.message} Your edits are still here. Copy anything you need before leaving the page.
            </p>
          ) : null}
          <article
            data-print="page"
            className="min-h-[70vh] rounded-xl border border-line bg-panel px-5 py-8 shadow-page sm:px-14 sm:py-14 lg:px-20"
            onClick={(e) => {
              // Clicking the empty margin below the text puts the cursor at the end, like paper.
              if (e.target === e.currentTarget && canEdit) editor?.commands.focus("end");
            }}
          >
            <EditorContent editor={editor} />
          </article>
          <footer className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-[13px] text-ink-3" data-print="hide">
            <span>{plural(words, "word")}</span>
            <span aria-live="polite">
              {remoteNote ?? (
                <>
                  Last edited <RelativeTime iso={shownEdit.at} />
                  {shownEdit.by ? ` by ${shownEdit.by === me.name ? "you" : shownEdit.by}` : ""}
                  <span className="sr-only"> at {clockTime(shownEdit.at)}</span>
                </>
              )}
            </span>
          </footer>
        </div>
      </main>

      <ShareDialog
        open={dialog === "share"}
        onOpenChange={(open) => setDialog(open ? "share" : null)}
        documentId={initial.id}
        title={title}
        role={initial.role}
      />
      <HistoryDialog
        open={dialog === "history"}
        onOpenChange={(open) => setDialog(open ? "history" : null)}
        documentId={initial.id}
        canRestore={canEdit}
        beforeRestore={() => autosave.flush()}
        onRestored={(result, version) => {
          showServerContent(result.content);
          autosave.acceptServer(result.revision, new Date().toISOString());
          toast.success(`Restored the version from ${clockTime(version.savedAt)}`);
        }}
      />
      <ConfirmDialog
        open={dialog === "delete" || dialog === "leave"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={dialog === "delete" ? `Delete “${title}”?` : `Remove “${title}”?`}
        description={
          dialog === "delete"
            ? "This deletes it for everyone it's shared with, along with its history. It can't be undone."
            : `You'll lose access. ${initial.owner.name} can share it with you again.`
        }
        confirmLabel={dialog === "delete" ? "Delete document" : "Remove"}
        onConfirm={removeDocument}
      />
    </div>
  );
}

/**
 * Puts the cursor at the start of the text, now. TipTap's own focus() waits a frame, which
 * lets it take focus back from wherever the person went in the meantime, and lets the first
 * keystroke after Enter land in the title.
 */
function focusStart(editor: Editor) {
  editor.commands.setTextSelection(1);
  editor.view.focus();
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}
