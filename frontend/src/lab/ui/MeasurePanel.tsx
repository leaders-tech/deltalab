/*
This file shows stage 2 "Измерения": the tape to read the length, the protractor and release, the stopwatch, and "write to journal".
Edit this file when the measuring controls or the checks before writing a measurement change.
Copy this file as a starting point for the measuring panel of another experiment.
*/

import { useEffect, useRef, useState } from "react";
import type { LabEngine } from "../engine";
import { fmt } from "../analysis";
import { formatStopwatch, prepareMeasurement } from "../measure";
import { BOBS } from "../physics";
import type { LabState, Measurement } from "../state";
import { TapeZoom } from "../TapeZoom";
import { useSnapshot } from "../useSnapshot";
import { Tex, TexText } from "../../shared/Tex";
import { numTex } from "../../shared/tex";
import { lowerNoun, t } from "../../shared/i18n";

const RAD = Math.PI / 180;

type Props = {
  engine: LabEngine | null;
  state: LabState;
  update: (change: (state: LabState) => LabState) => void;
  goToSetup: () => void;
};

export function MeasurePanel({ engine, state, update, goToSetup }: Props) {
  const snapshot = useSnapshot(engine);
  const { setup } = state;
  const stopwatchRef = useRef<HTMLDivElement | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // The stopwatch changes 60 times a second: write it straight into the page instead of re-rendering React.
  useEffect(() => {
    if (!engine) return;
    return engine.onFrame((seconds) => {
      if (stopwatchRef.current) stopwatchRef.current.textContent = formatStopwatch(seconds);
    });
  }, [engine]);

  // Space starts and stops the stopwatch, as on a real one, unless the student is typing.
  useEffect(() => {
    if (!engine || !setup.stopwatch) return;
    const isTyping = (target: EventTarget | null) =>
      target instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
    const onDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat || isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      engine.toggleStopwatch();
    };
    const onUp = (event: KeyboardEvent) => {
      if (event.code === "Space" && !isTyping(event.target)) event.preventDefault();
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [engine, setup.stopwatch]);

  const ready = !!snapshot?.ready;
  const swinging = !!snapshot?.swinging;
  const held = !!snapshot?.held;
  const atRest = ready && !swinging && !held;

  const record = () => {
    if (!engine) return;
    const result = prepareMeasurement({
      lengthText: state.lengthInput,
      oscillations: state.oscillations,
      stopwatch: engine.stopwatchReading,
      running: engine.snapshot().stopwatchRunning,
      angle: setup.protractor ? engine.releaseAngle : null,
      bob: setup.bob,
    });
    if (typeof result === "string") {
      setMessage({ kind: "error", text: result });
      return;
    }
    const measurement: Measurement = { ...result, id: crypto.randomUUID(), at: new Date().toISOString() };
    update((s) => ({ ...s, measurements: [...s.measurements, measurement] }));
    engine.resetStopwatch();
    setMessage({ kind: "ok", text: t("measure.written", { value: numTex(fmt(measurement.t / measurement.N, 3)), s: t("unit.s") }) });
  };

  if (!ready) {
    return (
      <aside className="side">
        <section className="panel">
          <h2>{t("measure.notReady")}</h2>
          <p className="lead">{t("measure.notReadyText")}</p>
          <div className="panel-body">
            <button type="button" className="btn" onClick={goToSetup}>
              {t("measure.toSetup")}
            </button>
          </div>
        </section>
      </aside>
    );
  }

  return (
    <aside className="side" aria-label={t("measure.aside")}>
      <section className="panel">
        <h2>
          <span className="step">1</span>
          {t("measure.lengthTitle")}
        </h2>
        <p className="lead">{t("measure.lengthLead")}</p>
        <div className="panel-body">
          {setup.tape && setup.bob ? (
            <div className="tape-wrap">
              <TapeZoom stringLength={setup.stringLength} bob={setup.bob} />
              {!atRest ? (
                <div className="tape-cover">
                  <span>
                    {held ? t("measure.held") : t("measure.moving")} {t("measure.noTapeOnMoving")}
                  </span>
                  <button type="button" className="btn secondary sm" onClick={() => engine?.stop()}>
                    {t("measure.stopPendulum")}
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="hint warn">
              {t("measure.noTape")}{" "}
              <button type="button" className="btn ghost sm" onClick={goToSetup}>
                {t("measure.addTape")}
              </button>
            </p>
          )}
          {setup.bob ? <p className="small muted">{t("measure.stamped", { name: lowerNoun(BOBS[setup.bob].name), label: BOBS[setup.bob].label })}</p> : null}
          <div className="inline-field">
            <label htmlFor="length-input">
              <Tex tex="l =" />
            </label>
            <input
              id="length-input"
              aria-label={t("measure.lengthInput")}
              className="input"
              inputMode="decimal"
              placeholder={t("measure.lengthPlaceholder")}
              value={state.lengthInput}
              maxLength={12}
              onChange={(event) => {
                const value = event.target.value;
                update((s) => ({ ...s, lengthInput: value }));
              }}
            />
            <span className="unit">{t("unit.cm")}</span>
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>
          <span className="step">2</span>
          {t("measure.angleTitle")}
        </h2>
        <p className="lead">{t("measure.angleLead")}</p>
        <div className="panel-body">
          <div className="reading" aria-live="polite">
            {setup.protractor ? (
              <>
                {snapshot?.protractor ?? <span className="muted">··</span>}
                <small>
                  {t("measure.byProtractor")}
                  {snapshot?.slack ? t("measure.slackParen") : snapshot?.protractor == null ? t("measure.ballMovingParen") : ""}
                </small>
              </>
            ) : (
              <small>{t("measure.noProtractor")}</small>
            )}
          </div>
          <label className="slider-row">
            <span className="labels">
              <span>{t("measure.pullBall")}</span>
              <span className="value">{held ? t("measure.holding") : swinging ? t("measure.swinging") : t("measure.hangs")}</span>
            </span>
            <input
              type="range"
              min={-60}
              max={60}
              step={0.5}
              value={held ? Math.round(snapshot!.heldAngle * 2) / 2 : 0}
              onChange={(event) => engine?.hold(Number(event.target.value) * RAD)}
              aria-valuetext={
                !setup.protractor
                  ? t("measure.angleUnknown")
                  : snapshot?.slack
                    ? t("measure.slack")
                    : snapshot?.protractor == null
                      ? t("measure.ballMoving")
                      : t("measure.degrees", { n: snapshot.protractor })
              }
            />
          </label>
          <div className="btn-row">
            <button type="button" className="btn" disabled={!held} onClick={() => engine?.release()}>
              {t("measure.release")}
            </button>
            <button type="button" className="btn secondary" disabled={!swinging && !held} onClick={() => engine?.stop()}>
              {t("measure.stop")}
            </button>
          </div>
          {state.counter ? (
            <p className="counter-note" aria-live="polite">
              {t("measure.fullSwings")} <strong>{snapshot?.oscillations ?? 0}</strong>
            </p>
          ) : null}
        </div>
      </section>

      <section className="panel">
        <h2>
          <span className="step">3</span>
          {t("measure.timeTitle")}
        </h2>
        <p className="lead">
          <TexText text={t("measure.timeLead")} />
        </p>
        <div className="panel-body">
          {setup.stopwatch ? (
            <>
              <div
                ref={stopwatchRef}
                className={snapshot?.stopwatchRunning ? "stopwatch running" : "stopwatch"}
                role="timer"
                aria-label={t("measure.stopwatch")}
              >
                {formatStopwatch(0)}
              </div>
              <div className="btn-row">
                <button type="button" className="btn" onClick={() => engine?.toggleStopwatch()}>
                  {snapshot?.stopwatchRunning ? t("measure.stopShort") : t("measure.start")}
                </button>
                <button type="button" className="btn secondary" onClick={() => engine?.resetStopwatch()} disabled={snapshot?.stopwatchRunning}>
                  {t("measure.reset")}
                </button>
              </div>
            </>
          ) : (
            <p className="hint warn">
              {t("measure.noStopwatch")}{" "}
              <button type="button" className="btn ghost sm" onClick={goToSetup}>
                {t("measure.addStopwatch")}
              </button>
            </p>
          )}
          <div className="inline-field">
            <label htmlFor="n-input">
              <TexText text={t("measure.oscillations")} />
            </label>
            <input
              id="n-input"
              className="input"
              type="number"
              min={1}
              max={100}
              step={1}
              style={{ width: 90 }}
              value={state.oscillations}
              onChange={(event) => {
                const value = Math.round(Number(event.target.value));
                update((s) => ({ ...s, oscillations: Number.isFinite(value) ? value : s.oscillations }));
              }}
            />
          </div>
          <button type="button" className="btn lg block" onClick={record} disabled={!setup.stopwatch}>
            {t("measure.write")}
          </button>
          {message ? (
            <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "alert" : "alert ok"}>
              <TexText text={message.text} />
            </p>
          ) : null}
          <label className="check">
            <input type="checkbox" checked={state.counter} onChange={(event) => update((s) => ({ ...s, counter: event.target.checked }))} />
            {t("measure.countHint")}
          </label>
        </div>
      </section>
    </aside>
  );
}
