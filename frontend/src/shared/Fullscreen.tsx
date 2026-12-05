/*
This file is the full screen mode of a 3D window (#49): the button in its top left corner opens the window with its
controls on the whole screen and closes it again (also Esc). It uses the browser full screen when the browser allows it
for an element, otherwise (iPhone) it lays the window over the page; either way the page under it does not scroll.
Edit this file when the full screen button or its behaviour changes.
Copy the pattern of useFullscreen + FullscreenButton for any other window that should open on the whole screen.
*/

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { t } from "./i18n";

export type FullscreenState = { on: boolean; toggle: () => void };

/** The class on <html> that stops the page from scrolling while a window is on the whole screen. */
export const NO_SCROLL = "no-scroll";

export function useFullscreen(ref: RefObject<HTMLElement | null>): FullscreenState {
  const [on, setOn] = useState(false);
  // "native": the browser full screen; "overlay": the window laid over the page.
  const mode = useRef<"native" | "overlay" | null>(null);

  useEffect(() => {
    const sync = () => {
      if (document.fullscreenElement === ref.current && ref.current) {
        mode.current = "native";
        setOn(true);
      } else if (mode.current === "native") {
        mode.current = null;
        setOn(false);
      }
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, [ref]);

  useEffect(() => {
    if (!on) return;
    document.documentElement.classList.add(NO_SCROLL);
    const onKey = (event: KeyboardEvent) => {
      // The browser closes its own full screen on Esc; the window laid over the page closes here.
      if (event.key === "Escape" && mode.current === "overlay") {
        mode.current = null;
        setOn(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.classList.remove(NO_SCROLL);
      window.removeEventListener("keydown", onKey);
    };
  }, [on]);

  const toggle = useCallback(() => {
    const element = ref.current;
    if (!element) return;
    if (on) {
      if (mode.current === "native" && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
      mode.current = null;
      setOn(false);
      return;
    }
    const overlay = () => {
      mode.current = "overlay";
      setOn(true);
    };
    if (document.fullscreenEnabled && typeof element.requestFullscreen === "function") {
      // When the browser refuses, the window is laid over the page instead.
      element.requestFullscreen().catch(overlay);
    } else {
      overlay();
    }
  }, [on, ref]);

  return { on, toggle };
}

export function FullscreenButton({ state }: { state: FullscreenState }) {
  const label = t(state.on ? "common.fullscreenExit" : "common.fullscreen");
  return (
    <button type="button" className="stage-full" aria-label={label} title={label} aria-pressed={state.on} onClick={state.toggle}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {state.on ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
      </svg>
    </button>
  );
}
