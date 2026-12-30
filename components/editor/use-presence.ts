"use client";

import { useEffect, useRef, useState } from "react";

import { api, ApiError } from "@/lib/client/api";
import { HEARTBEAT_SECONDS } from "@/lib/presence-timing";
import type { Collaborator, PresenceSnapshot } from "@/lib/server/presence";

/**
 * Checks in every few seconds while the tab is visible. Each answer says who else is here and
 * which revision is current; `onSnapshot` decides whether to reload. The check-in pauses in
 * background tabs and says goodbye when the editor closes, so others see people leave.
 */
export function usePresence(
  documentId: string,
  getMode: () => "viewing" | "editing",
  onSnapshot: (snapshot: PresenceSnapshot) => void,
  onLostAccess: (message: string) => void,
): Collaborator[] {
  const [people, setPeople] = useState<Collaborator[]>([]);
  const callbacks = useRef({ getMode, onSnapshot, onLostAccess });
  useEffect(() => {
    callbacks.current = { getMode, onSnapshot, onLostAccess };
  });

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;

    async function beat() {
      clearTimeout(timer);
      if (stopped || document.visibilityState !== "visible") return;
      controller = new AbortController();
      try {
        const snapshot = await api<PresenceSnapshot>(`/api/documents/${documentId}/presence`, {
          json: { mode: callbacks.current.getMode() },
          signal: controller.signal,
        });
        if (stopped) return;
        setPeople(snapshot.people);
        callbacks.current.onSnapshot(snapshot);
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
          stopped = true;
          callbacks.current.onLostAccess(error.message);
          return;
        }
        // Offline or a blip: keep the last known list and try again on the next beat.
      }
      if (!stopped) timer = setTimeout(() => void beat(), HEARTBEAT_SECONDS * 1000);
    }

    const onVisibility = () => {
      if (document.visibilityState === "visible") void beat();
    };
    document.addEventListener("visibilitychange", onVisibility);
    void beat();

    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
      // keepalive lets the request finish even as the page unloads.
      void api(`/api/documents/${documentId}/presence`, { method: "DELETE", keepalive: true }).catch(() => {});
    };
  }, [documentId]);

  return people;
}
