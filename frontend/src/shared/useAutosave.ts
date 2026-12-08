/*
This file saves the state of a lab project to the server by itself: a moment after the last change, and right away when
the page is left or hidden (a beacon). A failed save is kept and tried again. Any lab keeps its state this way.
Edit this file when the saving of projects changes.
Copy the hook pattern here for another value that must be saved in the background.
*/

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl, postJson } from "./api";

export type SaveStatus = "saved" | "saving" | "error";

/** Save the state a moment after the last change; on leaving the page send what is still waiting. */
export function useAutosave<T>(projectId: number, state: T | null): SaveStatus {
  const [status, setStatus] = useState<SaveStatus>("saved");
  const pending = useRef<T | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const running = useRef<Promise<void>>(Promise.resolve());
  const loaded = useRef(false);

  const retry = useRef<() => void>(() => {});

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    running.current = running.current.then(async () => {
      const next = pending.current;
      if (!next) return;
      pending.current = null;
      try {
        await postJson("/projects/save", { id: projectId, state: next });
        setStatus(pending.current ? "saving" : "saved");
      } catch {
        // Keep the newest unsaved state and try again a bit later.
        pending.current = pending.current ?? next;
        setStatus("error");
        timer.current = window.setTimeout(() => retry.current(), 5000);
      }
    });
    return running.current;
  }, [projectId]);

  useEffect(() => {
    retry.current = () => void flush();
  }, [flush]);

  useEffect(() => {
    if (!state) return;
    if (!loaded.current) {
      loaded.current = true;
      return;
    }
    pending.current = state;
    setStatus("saving");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 700);
  }, [state, flush]);

  useEffect(() => {
    const sendNow = () => {
      if (!pending.current) return;
      const body = new Blob([JSON.stringify({ id: projectId, state: pending.current })], { type: "application/json" });
      if (navigator.sendBeacon(apiUrl("/projects/save"), body)) pending.current = null;
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") sendNow();
    };
    window.addEventListener("pagehide", sendNow);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", sendNow);
      document.removeEventListener("visibilitychange", onHide);
      // Leaving the lab inside the app (for example back to the list): save right away.
      void flush();
    };
  }, [projectId, flush]);

  return status;
}
