/*
This file is the 3D window of the topic § 2.2: the vase, the jug, the measuring cylinder and the ruler (VaseScene.ts)
and the controls of the experiment. The student takes the jug or the cylinder in the hand (a button, a click on it in
the picture, or the key 1 or 2 with the picture in focus) and tilts it with the arrow keys (#56): the more it is
tilted, the faster the water runs, and below a certain tilt it does not run at all, as with a real jug. Shift makes the
tilt slow, for drops; the vessel stays tilted until it is turned back; Esc puts it on the table. The jug pours into the
cylinder, the cylinder pours into the vase (what has run into the vase is one portion when the cylinder is put back).
On a touch screen the two "tilt" buttons do the same. The page never says how much water there is: the student reads
it on the cylinder and on the ruler. Over the window: the full screen button, the front view and the eye level with the
water. Without WebGL the pouring still works (the table gets its columns), only the picture is missing.
Edit this file when the controls around the 3D window change.
Copy this file as a starting point for the 3D window of another olympiad topic.
*/

import { useEffect, useRef, useState } from "react";
import { VaseScene, type Vessel } from "./VaseScene";
import { CYLINDER_MAX_ML, fillCylinder, jugRate, MAX_PORTIONS, pourCylinder, tiltStep } from "./vase";
import { FullscreenButton, useFullscreen } from "../shared/Fullscreen";
import { TexText } from "../shared/Tex";
import { t } from "../shared/i18n";

type Props = {
  /** Water in the vase after each pour into it, ml (the last one is the water in the vase now). */
  pours: number[];
  /** Water in the cylinder now, ml. */
  cylinder: number;
  onCylinder: (ml: number) => void;
  /** The cylinder was put back after `poured` ml ran from it into the vase; `left` ml stay in it. */
  onPour: (poured: number, left: number) => void;
  onEmptyVase: () => void;
};

/** What is in the hand: the vessel, how far it is tilted, the water in the vase and in the cylinder while it pours. */
type Hand = { vessel: Vessel; tilt: number; vase: number; cylinder: number; startVase: number; last: number; frame: number };
type Live = { vase: number; cylinder: number };

const MORE = ["ArrowRight", "ArrowDown"];
const LESS = ["ArrowLeft", "ArrowUp"];

function typingIn(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));
}

export function VaseStage({ pours, cylinder, onCylinder, onPour, onEmptyVase }: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scene, setScene] = useState<VaseScene | null>(null);
  const [failed, setFailed] = useState(false);
  const fullscreen = useFullscreen(boxRef);
  const [held, setHeld] = useState<Vessel | null>(null);
  // While a vessel is in the hand the water changes here, frame by frame; the page keeps it when the vessel is put back.
  const [live, setLive] = useState<Live | null>(null);
  const hand = useRef<Hand | null>(null);
  const keys = useRef({ more: false, less: false, fine: false });
  const sceneRef = useRef<VaseScene | null>(null);
  // The picture and the keys are set up once; they call the newest take and release through these.
  const takeRef = useRef<(vessel: Vessel) => void>(() => undefined);
  const releaseRef = useRef<() => void>(() => undefined);
  const vase = pours.length ? pours[pours.length - 1] : 0;
  const inCylinder = live?.cylinder ?? cylinder;

  const release = () => {
    const current = hand.current;
    if (!current) return;
    cancelAnimationFrame(current.frame);
    hand.current = null;
    keys.current.more = false;
    keys.current.less = false;
    sceneRef.current?.setFlow(0);
    sceneRef.current?.setHeld(null);
    setHeld(null);
    setLive(null);
    if (current.vessel === "jug") onCylinder(current.cylinder);
    else if (current.vase - current.startVase > 0.05) onPour(current.vase - current.startVase, current.cylinder);
  };

  const step = (now: number) => {
    const current = hand.current;
    if (!current) return;
    const seconds = Math.min(0.1, (now - current.last) / 1000);
    current.last = now;
    const direction = (keys.current.more ? 1 : 0) - (keys.current.less ? 1 : 0);
    current.tilt = tiltStep(current.tilt, direction, seconds, keys.current.fine);
    let flow = 0;
    if (current.vessel === "jug") {
      const before = current.cylinder;
      current.cylinder = fillCylinder(before, jugRate(current.tilt), seconds);
      flow = seconds > 0 ? (current.cylinder - before) / seconds : 0;
    } else {
      const next = pourCylinder(current.vase, current.cylinder, current.tilt, seconds);
      flow = seconds > 0 ? (next.vase - current.vase) / seconds : 0;
      current.vase = next.vase;
      current.cylinder = next.cylinder;
    }
    const drawn = sceneRef.current;
    if (drawn) {
      drawn.setTilt(current.tilt);
      drawn.setFlow(flow);
      drawn.showWater(current.vase, current.cylinder);
    }
    setLive((before) => (before && before.vase === current.vase && before.cylinder === current.cylinder ? before : { vase: current.vase, cylinder: current.cylinder }));
    current.frame = requestAnimationFrame(step);
  };

  const take = (vessel: Vessel) => {
    // A vessel in the hand is put on the table first: one hand holds one vessel.
    if (hand.current) {
      release();
      return;
    }
    if (vessel === "cylinder" && (cylinder <= 0 || pours.length >= MAX_PORTIONS)) return;
    keys.current = { more: false, less: false, fine: false };
    hand.current = { vessel, tilt: 0, vase, cylinder, startVase: vase, last: performance.now(), frame: 0 };
    sceneRef.current?.setHeld(vessel);
    setHeld(vessel);
    setLive({ vase, cylinder });
    hand.current.frame = requestAnimationFrame(step);
  };

  useEffect(() => {
    if (!canvasRef.current) return;
    let created: VaseScene | null = null;
    try {
      created = new VaseScene(canvasRef.current, {
        onPick: (vessel) => {
          if (hand.current?.vessel === vessel) releaseRef.current();
          else takeRef.current(vessel);
        },
      });
    } catch {
      setFailed(true);
      return;
    }
    setScene(created);
    return () => {
      created?.dispose();
    };
  }, []);

  useEffect(() => {
    sceneRef.current = scene;
    takeRef.current = take;
    releaseRef.current = release;
  });

  useEffect(() => {
    if (scene && !hand.current) scene.showWater(vase, cylinder);
  }, [scene, vase, cylinder, held]);

  useEffect(
    () => () => {
      if (hand.current) cancelAnimationFrame(hand.current.frame);
      hand.current = null;
    },
    [],
  );

  // The arrow keys tilt the vessel in the hand, Shift slows the turn, Esc puts the vessel on the table.
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (!hand.current || typingIn(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      keys.current.fine = event.shiftKey;
      if (MORE.includes(event.key)) keys.current.more = true;
      else if (LESS.includes(event.key)) keys.current.less = true;
      else if (event.key === "Escape") releaseRef.current();
      else return;
      event.preventDefault();
    };
    const up = (event: KeyboardEvent) => {
      keys.current.fine = event.shiftKey;
      if (MORE.includes(event.key)) keys.current.more = false;
      else if (LESS.includes(event.key)) keys.current.less = false;
    };
    const lose = () => {
      keys.current.more = false;
      keys.current.less = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", lose);
    window.addEventListener("pointerup", lose);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", lose);
      window.removeEventListener("pointerup", lose);
    };
  }, []);

  const tiltButton = (direction: "more" | "less") => ({
    onPointerDown: (event: React.PointerEvent) => {
      event.preventDefault();
      keys.current.fine = false;
      keys.current[direction] = true;
    },
    onPointerUp: () => {
      keys.current[direction] = false;
    },
    onPointerCancel: () => {
      keys.current[direction] = false;
    },
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        keys.current[direction] = true;
      }
    },
    onKeyUp: (event: React.KeyboardEvent) => {
      if (event.key === " " || event.key === "Enter") keys.current[direction] = false;
    },
    onContextMenu: (event: React.MouseEvent) => event.preventDefault(),
  });

  // 1 and 2 take the jug and the cylinder while the keyboard focus is in this window.
  const onStageKey = (event: React.KeyboardEvent) => {
    if (typingIn(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "1") take("jug");
    else if (event.key === "2") take("cylinder");
  };

  const full = inCylinder >= CYLINDER_MAX_ML - 0.01;

  return (
    <div className={fullscreen.on ? "olymp-ruler olymp-full" : "olymp-ruler"} ref={boxRef} onKeyDown={onStageKey}>
      <div className="olymp-dims olymp-pour">
        <button type="button" className="btn sm" aria-pressed={held === "jug"} onClick={() => (held === "jug" ? release() : take("jug"))}>
          {held === "jug" ? t("olymp.t22.putJug") : t("olymp.t22.takeJug")}
        </button>
        <button
          type="button"
          className="btn sm"
          aria-pressed={held === "cylinder"}
          disabled={held !== "cylinder" && (cylinder <= 0 || pours.length >= MAX_PORTIONS)}
          onClick={() => (held === "cylinder" ? release() : take("cylinder"))}
        >
          {held === "cylinder" ? t("olymp.t22.putCylinder") : t("olymp.t22.takeCylinder")}
        </button>
        {held ? (
          <>
            <button type="button" className="btn sm secondary" {...tiltButton("less")}>
              {t("olymp.t22.tiltLess")}
            </button>
            <button type="button" className="btn sm secondary" {...tiltButton("more")}>
              {t("olymp.t22.tiltMore")}
            </button>
          </>
        ) : null}
        <button type="button" className="btn sm secondary" disabled={held !== null || cylinder <= 0} onClick={() => onCylinder(0)}>
          {t("olymp.t22.emptyCylinder")}
        </button>
        <button type="button" className="btn sm secondary" disabled={held !== null || pours.length === 0} onClick={onEmptyVase}>
          {t("olymp.t22.empty")}
        </button>
        <span className="olymp-poured" role="status">
          {held === "jug"
            ? full
              ? t("olymp.t22.cylinderFull")
              : t("olymp.t22.holdingJug")
            : held === "cylinder"
              ? t("olymp.t22.holdingCylinder")
              : full
                ? t("olymp.t22.cylinderFull")
                : pours.length >= MAX_PORTIONS
                  ? t("olymp.t22.enough", { n: pours.length })
                  : t("olymp.t22.transfers", { n: pours.length })}
        </span>
      </div>
      <div className="olymp-stage olymp-vase-stage">
        <canvas ref={canvasRef} tabIndex={0} role="img" aria-label={t("olymp.t22.view")} />
        {failed ? <p className="no3d">{t("lab.noWebgl")}</p> : null}
        <FullscreenButton state={fullscreen} />
        {!failed && scene ? (
          <>
            <div className="stage-tools">
              <button type="button" className="btn secondary sm" onClick={() => scene.resetView()}>
                {t("lab.frontView")}
              </button>
              <button type="button" className="btn secondary sm" disabled={inCylinder <= 0} onClick={() => scene.eyeLevelCylinder()}>
                {t("olymp.t22.eyeCylinder")}
              </button>
              <button type="button" className="btn secondary sm" disabled={pours.length === 0} onClick={() => scene.eyeLevel()}>
                {t("olymp.t22.eyeLevel")}
              </button>
            </div>
            <span className="olymp-stage-tip" style={{ bottom: 12 }}>
              {t("olymp.t22.stageTip")}
            </span>
          </>
        ) : null}
      </div>
      <p className="muted small">{t("olymp.t22.keysHint")}</p>
      <p className="muted small">
        <TexText text={t("olymp.t22.zeroHint")} />
      </p>
    </div>
  );
}
