"use client";

import { Placeholder } from "@tiptap/extensions";
import type { Node as PMNode } from "@tiptap/pm/model";
import { type Editor, EditorContent, useEditor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import {
  ArrowLeft,
  Download,
  Eye,
  EyeOff,
  History,
  LogOut,
  MessageSquare,
  MessageSquarePlus,
  MoreHorizontal,
  Palette,
  Wand2,
  Printer,
  Sparkles,
  Trash2,
  UserPlus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { CommandPalette, type PaletteGroup, PaletteButton } from "@/components/command-palette";
import { RoleBadge } from "@/components/people";
import { ACCENTS, AppearanceMenu, useTheme } from "@/components/theme";
import { RelativeTime } from "@/components/relative-time";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Tooltip } from "@/components/ui/tooltip";
import { useUser } from "@/components/user-context";
import { api, ApiError, redirectToSignIn } from "@/lib/client/api";
import { cn } from "@/lib/cn";
import type { DocContent } from "@/lib/editor/content";
import { documentExtensions } from "@/lib/editor/extensions";
import { clockTime, plural } from "@/lib/format";
import { can } from "@/lib/access-rules";
import type { DocumentDetail } from "@/lib/server/documents";
import type { PresenceSnapshot } from "@/lib/server/presence";

import { AssistantDialog, type AssistantRequest, type RewriteMode } from "./assistant-dialog";
import { CommentsPanel, type Draft } from "./comments-panel";
import { ConflictBanner } from "./conflict-banner";
import { HistoryDialog } from "./history-dialog";
import { PresenceStack } from "./presence-stack";
import { SaveStatus } from "./save-status";
import { ShareDialog } from "./share-dialog";
import { TitleField, type TitleFieldHandle } from "./title-field";
import { EditorToolbar } from "./toolbar";
import { useAutosave } from "./use-autosave";
import { useComments } from "./use-comments";
import { usePresence } from "./use-presence";

/** Counted as "editing" for others for this long after the last keystroke. */
const EDITING_WINDOW_MS = 15_000;

export function DocumentEditor({
  initial,
  isNew,
  assistant,
}: {
  initial: DocumentDetail;
  isNew: boolean;
  /** Whether the writing assistant is set up on this site. */
  assistant: boolean;
}) {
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
  const canComment = can(initial.role, "comment");
  const comments = useComments(initial.id);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [activeThread, setActiveThread] = useState<string | null>(null);
  const [anchoredIds, setAnchoredIds] = useState<string[]>([]);
  /** A comment being written, and the stretch of text it will be attached to. */
  const [draft, setDraft] = useState<(Draft & { from: number; to: number }) | null>(null);
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  });
  /** Clicks on highlighted text open their thread; a ref, because the editor is created once. */
  const onAnchorClick = useRef<(ids: string[]) => void>(() => {});
  const wide = useMediaQuery("(min-width: 1024px)");
  const theme = useTheme();
  const [paletteOpen, setPaletteOpen] = useState(false);
  /** Focus mode: only the words. Ctrl/Cmd+. or the palette toggles it; Esc leaves. */
  const [focus, setFocus] = useState(false);
  const progress = useScrollProgress();
  /** An open assistant request, and the stretch of text a rewrite will replace. */
  const [assist, setAssist] = useState<(AssistantRequest & { from?: number; to?: number }) | null>(null);
  const assistRef = useRef(assist);
  useEffect(() => {
    assistRef.current = assist;
  });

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
      handleClick: (view, pos) => {
        const ids = view.state.doc
          .resolve(pos)
          .marks()
          .filter((mark) => mark.type.name === "comment")
          .map((mark) => mark.attrs.threadId as string);
        if (ids.length > 0) onAnchorClick.current(ids);
        return false;
      },
    },
    onCreate: ({ editor: e }) => {
      setWords(countWords(e.state.doc.textBetween(0, e.state.doc.content.size, " ", " ")));
      setAnchoredIds((prev) => sameList(prev, anchorsIn(e.state.doc)));
      if (focusWhenReady.current) {
        focusWhenReady.current = false;
        focusStart(e);
      }
    },
    onUpdate: ({ editor: e, transaction }) => {
      setWords(countWords(e.state.doc.textBetween(0, e.state.doc.content.size, " ", " ")));
      setAnchoredIds((prev) => sameList(prev, anchorsIn(e.state.doc)));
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
      setAnchoredIds((prev) => sameList(prev, anchorsIn(editor.state.doc)));
    },
    [editor],
  );

  // Someone else saved and this editor holds nothing unsaved: load their version.
  const onSnapshot = useCallback(
    async (snapshot: PresenceSnapshot) => {
      if (!titleRef.current?.isEditing() && snapshot.title !== title) {
        titleRef.current?.setFromServer(snapshot.title, snapshot.updatedAt);
      }
      comments.sync(snapshot.comments);
      // While a comment or a rewrite is in progress it refers to positions in this text; hold reloads.
      if (draftRef.current || assistRef.current) return;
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
    [autosave, comments, initial.id, me.name, showServerContent, title],
  );

  // Keep the draft's range on the same words while the person edits elsewhere in the text.
  useEffect(() => {
    if (!editor) return;
    const onTransaction = ({ transaction }: { transaction: { docChanged: boolean; mapping: { map: (pos: number, assoc?: number) => number } } }) => {
      const current = draftRef.current;
      if (!current || !transaction.docChanged) return;
      setDraft({ ...current, from: transaction.mapping.map(current.from, 1), to: transaction.mapping.map(current.to, -1) });
    };
    editor.on("transaction", onTransaction);
    return () => {
      editor.off("transaction", onTransaction);
    };
  }, [editor]);

  const startComment = useCallback(() => {
    if (!editor || !canComment) return;
    const { from, to, empty } = editor.state.selection;
    const quote = editor.state.doc.textBetween(from, to, " ").trim();
    if (empty || !quote) {
      toast("Select the words you want to comment on first.");
      return;
    }
    setDraft({ quote: quote.slice(0, 500), from, to });
    setActiveThread(null);
    setCommentsOpen(true);
  }, [editor, canComment]);

  async function submitDraft(body: string): Promise<boolean> {
    if (!editor || !draft) return false;
    const { from, to } = draft;
    if (to <= from || editor.state.doc.textBetween(from, to, " ").trim() === "") {
      toast.error("The words you selected are gone. Select them again to comment.");
      setDraft(null);
      return false;
    }
    const threadId = crypto.randomUUID();
    if (!(await comments.create(threadId, draft.quote, body))) return false;
    // The anchor goes into the text like any edit, so it saves (and conflicts) the usual way.
    editor.chain().setTextSelection({ from, to }).setMark("comment", { threadId }).setTextSelection(to).run();
    setDraft(null);
    setActiveThread(threadId);
    return true;
  }

  function startRewrite(mode: RewriteMode) {
    if (!editor) return;
    const { from, to, empty } = editor.state.selection;
    const original = editor.state.doc.textBetween(from, to, "\n").trim();
    if (empty || !original) {
      toast("Select the text you want to rewrite first.");
      return;
    }
    if (original.length > 4000) {
      toast.error("Select 4,000 characters or fewer to rewrite.");
      return;
    }
    let formatted = false;
    editor.state.doc.nodesBetween(from, to, (node) => {
      if (node.marks.length > 0) formatted = true;
    });
    setAssist({ kind: "rewrite", mode, original, formatted, from, to });
  }

  /** Puts the accepted suggestion in place of the selection, as plain text: an ordinary edit. */
  function replaceSelection(text: string) {
    const current = assistRef.current;
    if (!editor || current?.from === undefined || current.to === undefined) return;
    const nodes = text.split("\n").flatMap((line, i) => [
      ...(i > 0 ? [{ type: "hardBreak" }] : []),
      ...(line ? [{ type: "text", text: line }] : []),
    ]);
    editor.chain().focus().insertContentAt({ from: current.from, to: current.to }, nodes).run();
    setAssist(null);
    toast.success("Replaced. Undo with Ctrl/⌘+Z if you change your mind.");
  }

  function insertSummary(points: string[]) {
    if (!editor) return;
    editor
      .chain()
      .insertContentAt(0, [
        { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Summary" }] },
        {
          type: "bulletList",
          content: points.map((point) => ({
            type: "listItem",
            content: [{ type: "paragraph", content: [{ type: "text", text: point }] }],
          })),
        },
      ])
      .run();
    setAssist(null);
    toast.success("Summary added at the top");
  }

  /** Scrolls the text to a thread's words and selects them. */
  const jumpTo = useCallback(
    (threadId: string) => {
      if (!editor) return;
      const range = anchorRange(editor.state.doc, threadId);
      if (!range) return;
      editor.commands.setTextSelection(range);
      editor.view.dom
        .querySelector(`[data-thread-id="${threadId}"]`)
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    },
    [editor],
  );

  useEffect(() => {
    onAnchorClick.current = (ids) => {
      const open = comments.threads?.find((t) => ids.includes(t.id) && !t.resolvedAt);
      if (!open) return;
      setActiveThread(open.id);
      setCommentsOpen(true);
    };
  });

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
      if ((e.metaKey || e.ctrlKey) && e.key === ".") {
        e.preventDefault();
        setFocus((v) => !v);
        return;
      }
      if (e.key === "Escape" && focus && !document.querySelector("[role=dialog]")) {
        setFocus(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.altKey && e.code === "KeyM") {
        e.preventDefault();
        startComment();
        return;
      }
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
  }, [autosave, canEdit, startComment, focus]);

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

  const paletteGroups: PaletteGroup[] = [
    {
      heading: "This document",
      items: [
        { id: "share", label: "Share…", icon: <UserPlus />, keywords: ["access", "invite"], run: () => setDialog("share") },
        { id: "comments", label: commentsOpen ? "Hide comments" : "Show comments", icon: <MessageSquare />, run: () => setCommentsOpen((v) => !v) },
        ...(canComment ? [{ id: "comment", label: "Comment on the selection", icon: <MessageSquarePlus />, run: startComment }] : []),
        { id: "history", label: "Version history", icon: <History />, keywords: ["restore", "undo"], run: () => setDialog("history") },
        ...(assistant ? [{ id: "summary", label: "Summarize with AI", icon: <Sparkles />, run: () => setAssist({ kind: "summary" }) }] : []),
        ...(assistant && canEdit
          ? (["shorter", "clearer", "grammar"] as const).map((mode) => ({
              id: mode,
              label: { shorter: "Make the selection shorter", clearer: "Make the selection clearer", grammar: "Fix spelling and grammar" }[mode],
              icon: <Wand2 />,
              keywords: ["ai", "rewrite"],
              run: () => startRewrite(mode),
            }))
          : []),
        { id: "focus", label: focus ? "Leave focus mode" : "Focus mode: just the words", icon: <Eye />, hint: "Ctrl/⌘ .", run: () => setFocus((v) => !v) },
        { id: "md", label: "Download as Markdown", icon: <Download />, run: () => downloadMarkdown(initial.id) },
        { id: "print", label: "Print or save as PDF", icon: <Printer />, run: () => window.print() },
      ],
    },
    {
      heading: "Go to",
      items: [{ id: "home", label: "All documents", icon: <ArrowLeft />, run: () => router.push("/") }],
    },
    {
      heading: "Appearance",
      items: [
        { id: "light", label: "Light mode", icon: <Palette />, run: () => theme.setMode("light") },
        { id: "dark", label: "Dark mode", icon: <Palette />, run: () => theme.setMode("dark") },
        ...ACCENTS.map((a) => ({ id: a.id, label: `${a.name} accent`, icon: <Palette />, run: () => theme.setAccent(a.id) })),
      ],
    },
  ];

  // A function, not a component: a component defined here would be new on every render and
  // would throw away a half-written comment.
  const commentsPanel = (inSheet: boolean) => (
    <CommentsPanel
      inSheet={inSheet}
      comments={comments}
      anchoredIds={anchoredIds}
      activeId={activeThread}
      onActivate={setActiveThread}
      onJump={jumpTo}
      canComment={canComment}
      draft={draft}
      onSubmitDraft={submitDraft}
      onCancelDraft={() => setDraft(null)}
      onClose={() => {
        setCommentsOpen(false);
        setDraft(null);
      }}
    />
  );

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
      <header
        className={cn(
          "glass sticky top-0 z-30 border-b border-line transition-[transform,opacity] duration-300",
          focus && "pointer-events-none -translate-y-full opacity-0",
        )}
        data-print="hide"
        aria-hidden={focus || undefined}
      >
        {/* How far through the document you are. */}
        <span
          aria-hidden
          className="bg-accent-gradient absolute bottom-0 left-0 h-0.5 origin-left transition-transform duration-150"
          style={{ width: "100%", transform: `scaleX(${progress})` }}
        />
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
          <PaletteButton onClick={() => setPaletteOpen(true)} className="hidden h-9 md:inline-flex" />
          <AppearanceMenu />
          <CommentsButton
            count={(comments.threads ?? []).filter((t) => !t.resolvedAt).length}
            open={commentsOpen}
            onClick={() => setCommentsOpen((v) => !v)}
          />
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
              {assistant ? (
                <MenuItem onSelect={() => setAssist({ kind: "summary" })}>
                  <Sparkles aria-hidden /> Summarize with AI
                </MenuItem>
              ) : null}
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
          <div className="flex justify-center px-2 pb-2">
            <div className="max-w-full overflow-hidden rounded-2xl border border-line bg-panel/80 shadow-lg">
            <EditorToolbar
              editor={editor}
              onComment={canComment ? startComment : undefined}
              onRewrite={assistant ? startRewrite : undefined}
            />
            </div>
          </div>
        ) : null}
      </header>

      <style>{highlightCss(comments.threads ?? [], activeThread)}</style>
      {focus ? (
        <button
          type="button"
          onClick={() => setFocus(false)}
          className="animate-pop glass fixed top-4 right-4 z-40 inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-2 text-[13px] text-ink-2 shadow-lg hover:text-ink"
          data-print="hide"
        >
          <EyeOff aria-hidden className="size-4" /> Leave focus mode
        </button>
      ) : null}
      <main id="main" className={cn("aurora flex flex-1 gap-6 px-2 py-4 sm:px-6 sm:py-10", focus && "-mt-28 sm:pt-20")}>
        <div className="mx-auto w-full max-w-[52rem] min-w-0">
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
            {editor && canEdit && (canComment || assistant) ? (
              <BubbleMenu editor={editor} options={{ placement: "top", offset: 10 }}>
                <div
                  role="toolbar"
                  aria-label="Selection"
                  className="animate-pop glass flex items-center gap-0.5 rounded-xl border border-line p-1 shadow-2xl"
                  data-print="hide"
                >
                  {canComment ? (
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={startComment} className="bubble-btn">
                      <MessageSquarePlus aria-hidden /> Comment
                      <span className="sr-only"> on selection</span>
                    </button>
                  ) : null}
                  {assistant ? (
                    <>
                      <span aria-hidden className="mx-0.5 h-5 w-px bg-line" />
                      <Sparkles aria-hidden className="mx-1 size-3.5 text-accent-ink" />
                      {(["shorter", "clearer", "grammar"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => startRewrite(mode)}
                          className="bubble-btn"
                          aria-label={{ shorter: "Shorten with AI", clearer: "Clarify with AI", grammar: "Fix grammar with AI" }[mode]}
                        >
                          {{ shorter: "Shorter", clearer: "Clearer", grammar: "Fix" }[mode]}
                        </button>
                      ))}
                    </>
                  ) : null}
                </div>
              </BubbleMenu>
            ) : null}
          </article>
          <footer className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1 text-[13px] text-ink-3" data-print="hide">
            <span>
              {plural(words, "word")} · {Math.max(1, Math.round(words / 220))} min read
            </span>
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
        {commentsOpen && wide ? (
          <aside
            aria-label="Comments"
            data-print="hide"
            className="sticky top-32 h-[calc(100dvh-10rem)] w-80 shrink-0 overflow-hidden rounded-xl border border-line bg-panel shadow-xs"
          >
            {commentsPanel(false)}
          </aside>
        ) : null}
      </main>
      {!wide ? (
        <Dialog open={commentsOpen} onOpenChange={setCommentsOpen} title="Comments" size="lg">
          <div className="flex h-[70dvh] min-h-0 flex-col border-t border-line">
            {commentsPanel(true)}
          </div>
        </Dialog>
      ) : null}

      <CommandPalette groups={paletteGroups} open={paletteOpen} onOpenChange={setPaletteOpen} />
      <AssistantDialog
        request={assist}
        documentId={initial.id}
        canEdit={canEdit}
        beforeSummary={() => autosave.flush()}
        onReplace={replaceSelection}
        onInsertSummary={insertSummary}
        onClose={() => setAssist(null)}
      />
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

function CommentsButton({ count, open, onClick }: { count: number; open: boolean; onClick: () => void }) {
  return (
    <Tooltip label={open ? "Hide comments" : "Show comments"}>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={open}
        aria-label={`Comments, ${count} open`}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm text-ink-2 hover:bg-sunk hover:text-ink aria-pressed:bg-sunk aria-pressed:text-ink"
      >
        <MessageSquare aria-hidden className="size-[18px]" />
        {count > 0 ? <span className="min-w-4 text-[13px] font-medium tabular-nums">{count}</span> : null}
      </button>
    </Tooltip>
  );
}

/** Highlights for open threads only; resolved threads keep their anchor but drop the colour. */
function highlightCss(threads: { id: string; resolvedAt: string | null }[], activeId: string | null): string {
  return threads
    .filter((t) => !t.resolvedAt)
    .map((t) => {
      const strong = t.id === activeId;
      // Thread ids are UUIDs, checked on the server, so they are safe inside a selector.
      return `.doc .comment-anchor[data-thread-id="${t.id}"]{background:var(${strong ? "--comment-strong" : "--comment"});box-shadow:inset 0 -2px 0 var(--comment-line);cursor:pointer}`;
    })
    .join("\n");
}

/** Thread ids anchored in the text, in reading order. */
function anchorsIn(doc: PMNode): string[] {
  const ids: string[] = [];
  doc.descendants((node) => {
    for (const mark of node.marks) {
      const id = mark.type.name === "comment" ? (mark.attrs.threadId as string) : null;
      if (id && !ids.includes(id)) ids.push(id);
    }
  });
  return ids;
}

/** Where a thread's words are, from the first to the last character it covers. */
function anchorRange(doc: PMNode, threadId: string): { from: number; to: number } | null {
  let from = -1;
  let to = -1;
  doc.descendants((node, pos) => {
    if (node.isText && node.marks.some((m) => m.type.name === "comment" && m.attrs.threadId === threadId)) {
      if (from === -1) from = pos;
      to = pos + node.nodeSize;
    }
  });
  return from === -1 ? null : { from, to };
}

/** Keeps the previous array when nothing changed, so React skips a render. */
function sameList(prev: string[], next: string[]): string[] {
  return prev.length === next.length && prev.every((id, i) => id === next[i]) ? prev : next;
}

/** 0 at the top of the page, 1 at the bottom. */
function useScrollProgress(): number {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener("scroll", onChange, { passive: true });
      window.addEventListener("resize", onChange);
      return () => {
        window.removeEventListener("scroll", onChange);
        window.removeEventListener("resize", onChange);
      };
    },
    () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      return max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    },
    () => 0,
  );
}

function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => true,
  );
}

/** A real download link, clicked, so the browser saves the file under its own name. */
function downloadMarkdown(documentId: string) {
  const link = document.createElement("a");
  link.href = `/api/documents/${documentId}/export?format=md`;
  link.download = "";
  link.click();
}

function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}
