"use client";

import { Check, ChevronDown, CornerDownRight, Loader2, MessageSquare, RotateCcw, Trash2, X } from "lucide-react";
import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

import { Avatar } from "@/components/people";
import { RelativeTime } from "@/components/relative-time";
import { Button } from "@/components/ui/button";
import { useUser } from "@/components/user-context";
import { cn } from "@/lib/cn";
import type { ThreadView } from "@/lib/server/comments";

import type { CommentsApi } from "./use-comments";

export type Draft = { quote: string };

/**
 * The comments side panel: a new-comment box when there's a selection to comment on, then open
 * threads in the order their text appears, threads whose text was deleted, and resolved ones.
 */
export function CommentsPanel({
  comments,
  anchoredIds,
  activeId,
  onActivate,
  onJump,
  canComment,
  draft,
  onSubmitDraft,
  onCancelDraft,
  onClose,
  inSheet = false,
}: {
  comments: CommentsApi;
  /** Thread ids anchored in the current text, in reading order. */
  anchoredIds: string[];
  activeId: string | null;
  onActivate: (id: string | null) => void;
  onJump: (id: string) => void;
  canComment: boolean;
  draft: Draft | null;
  onSubmitDraft: (body: string) => Promise<boolean>;
  onCancelDraft: () => void;
  onClose: () => void;
  /** Inside the phone sheet, which already has a title and a close button. */
  inSheet?: boolean;
}) {
  const [showResolved, setShowResolved] = useState(false);
  const threads = comments.threads;
  const open = (threads ?? []).filter((t) => !t.resolvedAt);
  const resolved = (threads ?? []).filter((t) => t.resolvedAt);
  const order = (t: ThreadView) => {
    const i = anchoredIds.indexOf(t.id);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  open.sort((a, b) => order(a) - order(b));

  return (
    <section
      aria-labelledby={inSheet ? undefined : "comments-heading"}
      aria-label={inSheet ? `${open.length} open comments` : undefined}
      className="flex h-full min-h-0 flex-col"
    >
      <div className={cn("flex items-center justify-between gap-2 border-b border-line px-4 py-3", inSheet && "hidden")}>
        <h2 id="comments-heading" className="flex items-center gap-2 text-sm font-semibold">
          <MessageSquare aria-hidden className="size-4 text-ink-3" /> Comments
          <span className="font-normal text-ink-3 tabular-nums">{open.length}</span>
        </h2>
        <Button size="icon-sm" variant="ghost" aria-label="Close comments" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {draft ? <DraftCard draft={draft} onSubmit={onSubmitDraft} onCancel={onCancelDraft} /> : null}
        {threads === null ? (
          <p className="flex items-center gap-2 p-2 text-sm text-ink-3">
            <Loader2 aria-hidden className="size-4 animate-spin" /> Loading comments…
          </p>
        ) : open.length === 0 && !draft ? (
          <div className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-sm text-ink-2">
            <p className="font-medium text-ink">No open comments</p>
            <p className="mt-1">
              {canComment
                ? "Select some text, then choose Comment in the toolbar."
                : "People who can edit this document can comment on it."}
            </p>
          </div>
        ) : null}
        {open.map((thread) => (
          <ThreadCard
            key={thread.id}
            thread={thread}
            detached={!anchoredIds.includes(thread.id)}
            active={activeId === thread.id}
            onActivate={() => {
              onActivate(thread.id);
              if (anchoredIds.includes(thread.id)) onJump(thread.id);
            }}
            comments={comments}
            canComment={canComment}
          />
        ))}
        {resolved.length > 0 ? (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowResolved((v) => !v)}
              aria-expanded={showResolved}
              className="flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-[13px] font-medium text-ink-2 hover:text-ink"
            >
              <ChevronDown aria-hidden className={cn("size-4 transition-transform", !showResolved && "-rotate-90")} />
              Resolved ({resolved.length})
            </button>
            {showResolved ? (
              <div className="mt-2 space-y-3">
                {resolved.map((thread) => (
                  <ThreadCard
                    key={thread.id}
                    thread={thread}
                    detached={!anchoredIds.includes(thread.id)}
                    active={activeId === thread.id}
                    onActivate={() => onActivate(thread.id)}
                    comments={comments}
                    canComment={canComment}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Quote({ text }: { text: string }) {
  return (
    <p className="line-clamp-2 border-l-2 border-[var(--comment-line)] pl-2 text-[13px] text-ink-2 italic">{text}</p>
  );
}

function DraftCard({
  draft,
  onSubmit,
  onCancel,
}: {
  draft: Draft;
  onSubmit: (body: string) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const id = useId();
  const textarea = useRef<HTMLTextAreaElement>(null);
  useEffect(() => textarea.current?.focus(), []);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    const ok = await onSubmit(body);
    setBusy(false);
    if (ok) setBody("");
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-accent/40 bg-panel p-3 shadow-sm ring-2 ring-accent/15">
      <Quote text={draft.quote} />
      <label htmlFor={id} className="sr-only">
        Your comment
      </label>
      <textarea
        id={id}
        ref={textarea}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => submitOnModEnter(e, () => void submit())}
        rows={3}
        maxLength={2000}
        placeholder="Add a comment"
        className="mt-2.5 block w-full resize-y rounded-lg border border-line-strong bg-panel px-2.5 py-2 text-sm outline-none placeholder:text-ink-3 focus:border-accent focus:ring-2 focus:ring-accent/25"
      />
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-xs text-ink-3">Ctrl/⌘ + Enter to post</span>
        <span className="flex gap-2">
          <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" type="submit" disabled={busy || !body.trim()}>
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
            Comment
          </Button>
        </span>
      </div>
    </form>
  );
}

function ThreadCard({
  thread,
  detached,
  active,
  onActivate,
  comments,
  canComment,
}: {
  thread: ThreadView;
  detached: boolean;
  active: boolean;
  onActivate: () => void;
  comments: CommentsApi;
  canComment: boolean;
}) {
  const me = useUser();
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);
  const card = useRef<HTMLElement>(null);
  const replyId = useId();
  const resolved = Boolean(thread.resolvedAt);

  useEffect(() => {
    if (active) card.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);

  async function sendReply(event?: FormEvent) {
    event?.preventDefault();
    if (!replyText.trim() || busy) return;
    setBusy(true);
    if (await comments.reply(thread.id, replyText)) setReplyText("");
    setBusy(false);
  }

  return (
    <article
      ref={card}
      aria-label={`Comment thread on “${thread.quote}”`}
      data-thread={thread.id}
      className={cn(
        "rounded-xl border bg-panel p-3 shadow-xs transition-colors",
        active ? "border-[var(--comment-line)] ring-2 ring-[var(--comment-line)]/30" : "border-line",
        resolved && "opacity-80",
      )}
    >
      <div className="flex items-start gap-2">
        <button type="button" onClick={onActivate} className="min-w-0 flex-1 rounded text-left" aria-label={`Show “${thread.quote}” in the text`}>
          <Quote text={thread.quote} />
        </button>
        {canComment ? (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={resolved ? "Reopen thread" : "Resolve thread"}
            title={resolved ? "Reopen" : "Resolve"}
            onClick={() => void comments.resolve(thread.id, !resolved)}
            className="-mt-1 -mr-1"
          >
            {resolved ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
          </Button>
        ) : null}
      </div>
      {detached ? (
        <p className="mt-2 rounded-md bg-sunk px-2 py-1 text-xs text-ink-2">The text this was on has been deleted.</p>
      ) : null}
      {resolved && thread.resolvedBy ? (
        <p className="mt-2 text-xs text-ink-3">
          Resolved by {thread.resolvedBy.name} <RelativeTime iso={thread.resolvedAt!} />
        </p>
      ) : null}
      <ol className="mt-3 space-y-3">
        {thread.comments.map((comment, i) => (
          <li key={comment.id} className={cn("flex gap-2.5", i > 0 && "border-t border-line pt-3")}>
            <Avatar id={comment.author?.id ?? "gone"} name={comment.author?.name ?? "Former member"} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="flex items-baseline justify-between gap-2 text-[13px]">
                <span className="truncate font-medium">{comment.author?.name ?? "Former member"}</span>
                <RelativeTime iso={comment.createdAt} className="shrink-0 text-xs text-ink-3" />
              </p>
              <p className="mt-0.5 text-sm break-words whitespace-pre-wrap">{comment.body}</p>
              {comment.author?.id === me.id && canComment ? (
                <button
                  type="button"
                  onClick={() => void comments.remove(thread.id, comment.id)}
                  className="mt-1 inline-flex items-center gap-1 text-xs text-ink-3 hover:text-bad"
                >
                  <Trash2 aria-hidden className="size-3" /> Delete
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {canComment && !resolved ? (
        <form onSubmit={sendReply} className="mt-3 flex items-end gap-2">
          <label htmlFor={replyId} className="sr-only">
            Reply to this thread
          </label>
          <textarea
            id={replyId}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            onKeyDown={(e) => submitOnModEnter(e, () => void sendReply())}
            rows={1}
            maxLength={2000}
            placeholder="Reply"
            className="block min-h-9 w-full resize-y rounded-lg border border-line-strong bg-panel px-2.5 py-1.5 text-sm outline-none placeholder:text-ink-3 focus:border-accent focus:ring-2 focus:ring-accent/25"
          />
          <Button size="icon" type="submit" aria-label="Send reply" disabled={busy || !replyText.trim()}>
            {busy ? <Loader2 className="animate-spin" aria-hidden /> : <CornerDownRight aria-hidden />}
          </Button>
        </form>
      ) : null}
    </article>
  );
}

function submitOnModEnter(event: KeyboardEvent, submit: () => void) {
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    submit();
  }
}
