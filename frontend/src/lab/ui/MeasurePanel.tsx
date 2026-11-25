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
import { Tex } from "../../shared/Tex";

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
    setMessage({ kind: "ok", text: `Записано: T = t / N = ${fmt(measurement.t / measurement.N, 3)} с.` });
  };

  if (!ready) {
    return (
      <aside className="side">
        <section className="panel">
          <h2>Установка не готова</h2>
          <p className="lead">Чтобы измерять, нужен собранный маятник: штатив, муфта с лапкой, нить и груз.</p>
          <div className="panel-body">
            <button type="button" className="btn" onClick={goToSetup}>
              ← К установке
            </button>
          </div>
        </section>
      </aside>
    );
  }

  return (
    <aside className="side" aria-label="Измерения">
      <section className="panel">
        <h2>
          <span className="step">1</span>Длина маятника
        </h2>
        <p className="lead">От точки подвеса до центра шара. Ноль рулетки — в точке подвеса.</p>
        <div className="panel-body">
          {setup.tape && setup.bob ? (
            <div className="tape-wrap">
              <TapeZoom stringLength={setup.stringLength} bob={setup.bob} />
              {!atRest ? (
                <div className="tape-cover">
                  <span>{held ? "Шар отклонён" : "Шар движется"} — к нему не приложить рулетку.</span>
                  <button type="button" className="btn secondary sm" onClick={() => engine?.stop()}>
                    Остановить маятник
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="hint warn">
              Без рулетки длину не измерить.{" "}
              <button type="button" className="btn ghost sm" onClick={goToSetup}>
                Поставить рулетку
              </button>
            </p>
          )}
          {setup.bob ? (
            <p className="small muted">
              На шаре выбито: {BOBS[setup.bob].name.toLowerCase()}, {BOBS[setup.bob].label}.
            </p>
          ) : null}
          <div className="inline-field">
            <label htmlFor="length-input">
              <Tex tex="l =" />
            </label>
            <input
              id="length-input"
              aria-label="Длина l, см"
              className="input"
              inputMode="decimal"
              placeholder="например, 62,4"
              value={state.lengthInput}
              maxLength={12}
              onChange={(event) => {
                const value = event.target.value;
                update((s) => ({ ...s, lengthInput: value }));
              }}
            />
            <span className="unit">см</span>
          </div>
        </div>
      </section>

      <section className="panel">
        <h2>
          <span className="step">2</span>Отклонение
        </h2>
        <p className="lead">Оттяните шар мышью в 3D-окне или ползунком и отпустите. Так же можно поймать качающийся шар.</p>
        <div className="panel-body">
          <div className="reading" aria-live="polite">
            {setup.protractor ? (
              <>
                {snapshot?.protractor ?? <span className="muted">··</span>}
                <small>° по транспортиру{snapshot?.protractor == null ? " (шар движется)" : ""}</small>
              </>
            ) : (
              <small>Транспортира нет — угол не узнать</small>
            )}
          </div>
          <label className="slider-row">
            <span className="labels">
              <span>Оттянуть шар</span>
              <span className="value">{held ? "держим" : swinging ? "качается" : "висит"}</span>
            </span>
            <input
              type="range"
              min={-60}
              max={60}
              step={0.5}
              value={held ? Math.round(snapshot!.heldAngle * 2) / 2 : 0}
              onChange={(event) => engine?.hold(Number(event.target.value) * RAD)}
              aria-valuetext={
                !setup.protractor ? "без транспортира угол неизвестен" : snapshot?.protractor == null ? "шар движется" : `${snapshot.protractor} градусов`
              }
            />
          </label>
          <div className="btn-row">
            <button type="button" className="btn" disabled={!held} onClick={() => engine?.release()}>
              Отпустить
            </button>
            <button type="button" className="btn secondary" disabled={!swinging && !held} onClick={() => engine?.stop()}>
              Остановить
            </button>
          </div>
          {state.counter ? (
            <p className="counter-note" aria-live="polite">
              Полных колебаний после отпускания: <strong>{snapshot?.oscillations ?? 0}</strong>
            </p>
          ) : null}
        </div>
      </section>

      <section className="panel">
        <h2>
          <span className="step">3</span>Время
        </h2>
        <p className="lead">Засеките время N полных колебаний. Пробел — старт/стоп.</p>
        <div className="panel-body">
          {setup.stopwatch ? (
            <>
              <div ref={stopwatchRef} className={snapshot?.stopwatchRunning ? "stopwatch running" : "stopwatch"} role="timer" aria-label="Секундомер">
                0:00,00
              </div>
              <div className="btn-row">
                <button type="button" className="btn" onClick={() => engine?.toggleStopwatch()}>
                  {snapshot?.stopwatchRunning ? "Стоп" : "Старт"}
                </button>
                <button type="button" className="btn secondary" onClick={() => engine?.resetStopwatch()} disabled={snapshot?.stopwatchRunning}>
                  Сброс
                </button>
              </div>
            </>
          ) : (
            <p className="hint warn">
              Без секундомера время не измерить.{" "}
              <button type="button" className="btn ghost sm" onClick={goToSetup}>
                Поставить секундомер
              </button>
            </p>
          )}
          <div className="inline-field">
            <label htmlFor="n-input">Число колебаний N =</label>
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
            Записать в журнал
          </button>
          {message ? (
            <p role={message.kind === "error" ? "alert" : "status"} className={message.kind === "error" ? "alert" : "alert ok"}>
              {message.text}
            </p>
          ) : null}
          <label className="check">
            <input type="checkbox" checked={state.counter} onChange={(event) => update((s) => ({ ...s, counter: event.target.checked }))} />
            Подсказка: считать колебания за меня
          </label>
        </div>
      </section>
    </aside>
  );
}
