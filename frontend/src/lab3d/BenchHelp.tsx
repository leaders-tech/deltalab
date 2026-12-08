/*
This file is the help around a 3D lab table (Bench.ts): the "?" button and the panel of the controls (the mouse, the
touchpad and the keys), which the "?" key opens and closes too and Esc closes, and the hint that follows the cursor
(what the button does on what is under it). The texts are in the three languages of the site.
Edit this file when the controls of Bench.ts change: the panel must say what the table really does.
Copy a row of ROWS for a new control.
*/

import { useEffect, useState } from "react";
import { t, type Key } from "../shared/i18n";
import { typing } from "./input";
import type { CursorHint } from "./Bench";

/** The rows of the panel: what to do, and what it does. */
const ROWS: { group: Key; rows: [Key, Key][] }[] = [
  {
    group: "lab3d.helpCamera",
    rows: [
      ["lab3d.keysRotate", "lab3d.doRotate"],
      ["lab3d.keysPan", "lab3d.doPan"],
      ["lab3d.keysZoom", "lab3d.doZoom"],
      ["lab3d.keysViews", "lab3d.doViews"],
      ["lab3d.keysReset", "lab3d.doReset"],
    ],
  },
  {
    group: "lab3d.helpHand",
    rows: [
      ["lab3d.keysTake", "lab3d.doTake"],
      ["lab3d.keysLean", "lab3d.doLean"],
      ["lab3d.keysTurn", "lab3d.doTurn"],
      ["lab3d.keysUpright", "lab3d.doUpright"],
      ["lab3d.keysRaise", "lab3d.doRaise"],
      ["lab3d.keysPut", "lab3d.doPut"],
      ["lab3d.keysHelp", "lab3d.doHelp"],
    ],
  },
];

const HINTS: Record<CursorHint, Key> = {
  take: "lab3d.hintTake",
  press: "lab3d.hintPress",
  held: "lab3d.hintHeld",
  move: "lab3d.hintMove",
  moving: "lab3d.hintMoving",
  link: "lab3d.hintLink",
  turn: "lab3d.hintTurn",
};

/** The "?" button and the panel of the controls, over the 3D window; a table may add its own groups of rows first. */
export function BenchHelp({ extra = [] }: { extra?: { group: Key; rows: [Key, Key][] }[] }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (typing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "?") {
        setOpen((value) => !value);
        event.preventDefault();
      } else if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <>
      <button
        type="button"
        className="btn secondary sm bench-help-button"
        aria-expanded={open}
        aria-label={t("lab3d.help")}
        title={t("lab3d.help")}
        onClick={() => setOpen((value) => !value)}
      >
        ?
      </button>
      {open ? (
        <div className="bench-help" role="dialog" aria-label={t("lab3d.helpTitle")}>
          <div className="bench-help-head">
            <strong>{t("lab3d.helpTitle")}</strong>
            <button type="button" className="btn secondary sm" onClick={() => setOpen(false)}>
              {t("common.close")}
            </button>
          </div>
          {[...extra, ...ROWS].map(({ group, rows }) => (
            <section key={group}>
              <h4>{t(group)}</h4>
              <dl>
                {rows.map(([keys, does]) => (
                  <div key={keys}>
                    <dt>{t(keys)}</dt>
                    <dd>{t(does)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      ) : null}
    </>
  );
}

/** The hint next to the cursor (none while the panel of the controls is what the student reads). */
export function CursorHintLabel({ hint, at }: { hint: CursorHint | null; at: { x: number; y: number } | null }) {
  if (!hint || !at) return null;
  return (
    <div className="bench-cursor-hint" style={{ left: at.x + 16, top: at.y + 18 }} aria-hidden="true">
      {t(HINTS[hint])}
    </div>
  );
}
