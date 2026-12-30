"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { api, ApiError, redirectToSignIn } from "@/lib/client/api";
import type { ThreadView } from "@/lib/server/comments";

const messageOf = (e: unknown, fallback: string) => {
  if (e instanceof ApiError && e.status === 401) redirectToSignIn();
  return e instanceof ApiError ? e.message : fallback;
};

/**
 * The document's comment threads. Loaded once, then again whenever a presence check-in says
 * they changed, so other people's comments appear within a few seconds.
 */
export function useComments(documentId: string) {
  const [threads, setThreads] = useState<ThreadView[] | null>(null);
  const stamp = useRef<string | null>(null);
  const base = `/api/documents/${documentId}/comments`;

  const reload = useCallback(async () => {
    try {
      setThreads(await api<ThreadView[]>(base));
    } catch (e) {
      // Keep what's on screen; the next check-in will try again.
      if (e instanceof ApiError && e.status === 401) redirectToSignIn();
    }
  }, [base]);

  useEffect(() => {
    let cancelled = false;
    api<ThreadView[]>(base)
      .then((list) => {
        if (!cancelled) setThreads(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [base]);

  /** Called with each check-in's fingerprint; refetches only when it changed. */
  const sync = useCallback(
    (next: string) => {
      if (stamp.current !== null && stamp.current !== next) void reload();
      stamp.current = next;
    },
    [reload],
  );

  const run = useCallback(
    async (action: () => Promise<unknown>, failure: string): Promise<boolean> => {
      try {
        await action();
        await reload();
        return true;
      } catch (e) {
        toast.error(messageOf(e, failure));
        return false;
      }
    },
    [reload],
  );

  return {
    threads,
    sync,
    create: (threadId: string, quote: string, body: string) =>
      run(() => api(base, { json: { threadId, quote, body } }), "Couldn't add the comment. Try again."),
    reply: (threadId: string, body: string) =>
      run(() => api(`${base}/${threadId}/replies`, { json: { body } }), "Couldn't send the reply. Try again."),
    resolve: (threadId: string, resolved: boolean) =>
      run(
        () => api(`${base}/${threadId}`, { method: "PATCH", json: { resolved } }),
        resolved ? "Couldn't resolve the thread. Try again." : "Couldn't reopen the thread. Try again.",
      ),
    remove: (threadId: string, commentId: string) =>
      run(
        () => api(`${base}/${threadId}/replies/${commentId}`, { method: "DELETE" }),
        "Couldn't delete the comment. Try again.",
      ),
  };
}

export type CommentsApi = ReturnType<typeof useComments>;
