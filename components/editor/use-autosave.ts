"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { api, ApiError, redirectToSignIn } from "@/lib/client/api";
import { Autosave, type SaveResult } from "@/lib/client/autosave";
import type { DocContent } from "@/lib/editor/content";
import type { ConflictDetails } from "@/lib/server/documents";

/** Translates the API's answers into the outcomes the autosave state machine understands. */
async function saveToServer(documentId: string, content: DocContent, baseRevision: number): Promise<SaveResult> {
  try {
    const saved = await api<{ revision: number; updatedAt: string }>(`/api/documents/${documentId}/content`, {
      method: "PUT",
      json: { content, baseRevision },
    });
    return { ok: true, ...saved };
  } catch (error) {
    if (!(error instanceof ApiError)) return { ok: false, kind: "retryable", message: "Couldn't save. Retrying…" };
    if (error.status === 409) {
      return { ok: false, kind: "conflict", message: error.message, details: error.details as ConflictDetails };
    }
    if (error.status === 401) {
      redirectToSignIn();
      return { ok: false, kind: "fatal", message: error.message };
    }
    // Offline, timeouts and server errors may pass; a refusal (403, 404, 400, 413) won't.
    if (error.status === 0 || error.status === 429 || error.status >= 500) {
      return { ok: false, kind: "retryable", message: error.message };
    }
    return { ok: false, kind: "fatal", message: error.message };
  }
}

export function useAutosave(documentId: string, initial: { revision: number; updatedAt: string }) {
  const [autosave] = useState(
    () =>
      new Autosave((content, base) => saveToServer(documentId, content, base), {
        revision: initial.revision,
        lastSavedAt: initial.updatedAt,
      }),
  );
  const state = useSyncExternalStore(
    (listener) => autosave.subscribe(listener),
    () => autosave.snapshot,
    () => autosave.snapshot,
  );

  useEffect(() => {
    // Leaving the tab is the most likely moment to lose work: save at once.
    const onHidden = () => {
      if (document.visibilityState === "hidden") void autosave.flush();
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!autosave.hasUnsavedChanges) return;
      void autosave.flush();
      event.preventDefault();
    };
    // Back online: try now instead of waiting out the backoff.
    const onOnline = () => void autosave.flush();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("online", onOnline);
    };
  }, [autosave]);

  useEffect(() => () => autosave.dispose(), [autosave]);

  return { autosave, state };
}
