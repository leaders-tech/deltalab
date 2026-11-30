/*
This file shows stage 1 "Установка": the equipment list, the clamp height, the string length, and the choice of ball.
The main way to assemble is dragging equipment in the 3D window; the buttons here do the same for keyboard users.
Edit this file when equipment, assembly rules shown to the student, or setup controls change.
Copy this file as a starting point for the setup panel of another experiment.
*/

import { useState } from "react";
import { BOBS, BOB_IDS, CLAMP_MAX, CLAMP_MIN, STRING_MIN, maxStringLength, type BobId } from "../physics";
import { fitString, missingInstruments, pendulumReady, placeItem, removeItem, setupProblems, type Setup, type SetupItemId } from "../state";
import { BallIcon, ClampIcon, ProtractorIcon, StandIcon, StopwatchIcon, StringIcon, TapeIcon } from "../../shared/icons";
import { t } from "../../shared/i18n";

type Props = {
  setup: Setup;
  onChange: (setup: Setup) => void;
  onNext: () => void;
  spatial?: boolean;
};

type ItemInfo = { id: SetupItemId; name: string; text: string; icon: React.ReactNode };

const ITEMS: ItemInfo[] = [
  { id: "stand", name: t("setup.standName"), text: t("setup.standText"), icon: <StandIcon /> },
  { id: "clamp", name: t("eq.clamp"), text: t("setup.clampText"), icon: <ClampIcon /> },
  { id: "string", name: t("eq.string"), text: t("setup.stringText"), icon: <StringIcon /> },
  { id: "bob", name: t("eq.bob"), text: t("setup.bobText"), icon: <BallIcon /> },
  { id: "tape", name: t("eq.tape"), text: t("setup.tapeText"), icon: <TapeIcon /> },
  { id: "protractor", name: t("eq.protractor"), text: t("setup.protractorText"), icon: <ProtractorIcon /> },
  { id: "stopwatch", name: t("eq.stopwatch"), text: t("setup.stopwatchText"), icon: <StopwatchIcon /> },
];

function installed(setup: Setup, id: SetupItemId): boolean {
  return id === "bob" ? setup.bob !== null : setup[id];
}

export function SetupPanel({ setup, onChange, onNext, spatial = false }: Props) {
  const [hint, setHint] = useState<{ id: SetupItemId; text: string } | null>(null);
  const problems = setupProblems(setup);
  const instruments = missingInstruments(setup);
  const ready = pendulumReady(setup) && problems.length === 0;
  const bob = setup.bob ? BOBS[setup.bob] : null;
  const maxString = maxStringLength(setup.clampHeight, bob);

  const add = (id: SetupItemId, bobId?: BobId) => {
    const result = placeItem(setup, id, { bob: bobId });
    if ("error" in result) {
      setHint({ id, text: spatial && id === "tape" && result.error === t("setup.needClampForTape") ? t("spatial.rulerNeedClamp") : result.error });
      return;
    }
    setHint(null);
    onChange(result.setup);
  };

  const remove = (id: SetupItemId) => {
    setHint(null);
    onChange(removeItem(setup, id));
  };

  return (
    <aside className="side" aria-label={t("setup.aside")}>
      <section className="panel">
        <h2>{t("setup.title")}</h2>
        <p className="lead">{t("setup.lead")}</p>
        <div className="panel-body equip">
          {ITEMS.map((original) => {
            const item = spatial && original.id === "tape" ? { ...original, name: t("spatial.ruler"), text: t("spatial.rulerText") } : original;
            const on = installed(setup, item.id);
            return (
              <div key={item.id} className={on ? "equip-item on" : "equip-item"}>
                <div className="equip-row">
                  <span className="equip-icon">{item.id === "bob" && bob ? <BallIcon color={bob.color} /> : item.icon}</span>
                  <span className="equip-text">
                    <strong>
                      {item.name} <em className={on ? "equip-state on" : "equip-state"}>{on ? t("setup.inPlace") : t("setup.onTable")}</em>
                    </strong>
                    <span>{item.text}</span>
                  </span>
                  {item.id === "bob" ? null : on ? (
                    <button type="button" className="btn secondary sm" onClick={() => remove(item.id)} aria-label={t("setup.removeNamed", { name: item.name })}>
                      {t("setup.remove")}
                    </button>
                  ) : (
                    <button type="button" className="btn secondary sm" onClick={() => add(item.id)} aria-label={t("setup.addNamed", { name: item.name })}>
                      {t("setup.add")}
                    </button>
                  )}
                </div>

                {hint?.id === item.id ? (
                  <p className="equip-hint" role="alert">
                    {hint.text}
                  </p>
                ) : null}

                {item.id === "clamp" && setup.clamp ? (
                  <label className="slider-row">
                    <span className="labels">
                      <span>{t("setup.height")}</span>
                      <span className="value">
                        {Math.round(setup.clampHeight * 100)} {t("unit.cm")}
                      </span>
                    </span>
                    <input
                      type="range"
                      min={CLAMP_MIN}
                      max={CLAMP_MAX}
                      step={0.01}
                      value={setup.clampHeight}
                      onChange={(event) => onChange(fitString({ ...setup, clampHeight: Number(event.target.value) }))}
                    />
                  </label>
                ) : null}

                {item.id === "string" && setup.string ? (
                  <label className="slider-row">
                    <span className="labels">
                      <span>{t("setup.stringLength")}</span>
                      <span className="value">{t(spatial ? "spatial.measureWithRuler" : "setup.measureWithTape")}</span>
                    </span>
                    <input
                      type="range"
                      min={STRING_MIN}
                      max={Math.max(STRING_MIN, maxString)}
                      step={0.005}
                      value={Math.min(setup.stringLength, maxString)}
                      onChange={(event) => onChange({ ...setup, stringLength: Number(event.target.value) })}
                      aria-valuetext={t(spatial ? "spatial.rulerValue" : "setup.stringValueText")}
                    />
                    <span className="ends">
                      <span>{t("setup.shorter")}</span>
                      <span>{t("setup.longer")}</span>
                    </span>
                  </label>
                ) : null}

                {item.id === "bob" ? (
                  <div className="bobs" role="group" aria-label={t("setup.chooseBob")}>
                    {BOB_IDS.map((id) => {
                      const b = BOBS[id];
                      return (
                        <button
                          key={id}
                          type="button"
                          className="bob-choice"
                          aria-pressed={setup.bob === id}
                          onClick={() => (setup.bob === id ? remove("bob") : add("bob", id))}
                        >
                          <i className="bob-dot" style={{ background: b.color }} />
                          <span style={{ flex: 1 }}>
                            <strong style={{ display: "block", fontSize: 14, color: "var(--ink)", fontWeight: 500 }}>{b.name}</strong>
                            {b.label}
                          </span>
                          <span>{setup.bob === id ? t("setup.hanging") : t("setup.hang")}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel" aria-live="polite">
        <h2>{t("setup.check")}</h2>
        <div className="panel-body">
          {problems.length > 0 ? (
            <ul className="status-list">
              {problems.map((problem) => (
                <li key={problem}>
                  <span aria-hidden="true">○</span>
                  {problem}
                </li>
              ))}
            </ul>
          ) : (
            <p className="alert ok">{t("setup.ready")}</p>
          )}
          {ready && instruments.length > 0 ? (
            <p className="hint warn">
              {t("setup.stillNeed", {
                list: instruments.map((item) => (spatial && item === t("setup.missingTape") ? t("spatial.rulerMissing") : item)).join("; "),
              })}
            </p>
          ) : null}
          {ready && !setup.protractor ? <p className="hint">{t("setup.noProtractor")}</p> : null}
          {!spatial ? (
            <button type="button" className="btn lg block" disabled={!ready} onClick={onNext}>
              {t("setup.toMeasure")}
            </button>
          ) : null}
        </div>
      </section>
    </aside>
  );
}
