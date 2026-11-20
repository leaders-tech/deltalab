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

type Props = {
  setup: Setup;
  onChange: (setup: Setup) => void;
  onNext: () => void;
};

type ItemInfo = { id: SetupItemId; name: string; text: string; icon: React.ReactNode };

const ITEMS: ItemInfo[] = [
  { id: "stand", name: "Штатив лабораторный", text: "Стойка 125 см на тяжёлом основании.", icon: <StandIcon /> },
  { id: "clamp", name: "Муфта с лапкой", text: "Крепится к стойке. Кольцо на конце лапки — точка подвеса.", icon: <ClampIcon /> },
  { id: "string", name: "Нить", text: "Тонкая, почти нерастяжимая. Длину можно менять.", icon: <StringIcon /> },
  { id: "bob", name: "Груз", text: "Шар с крючком. Масса и диаметр выбиты на шаре.", icon: <BallIcon /> },
  { id: "tape", name: "Рулетка", text: "Цена деления 1 мм. Ноль совпадает с точкой подвеса.", icon: <TapeIcon /> },
  { id: "protractor", name: "Транспортир", text: "Цена деления 1°. Крепится у точки подвеса.", icon: <ProtractorIcon /> },
  {
    id: "stopwatch",
    name: "Секундомер",
    text: "Показывает сотые доли секунды. Нажимаете вы сами — время реакции войдёт в погрешность.",
    icon: <StopwatchIcon />,
  },
];

function installed(setup: Setup, id: SetupItemId): boolean {
  return id === "bob" ? setup.bob !== null : setup[id];
}

export function SetupPanel({ setup, onChange, onNext }: Props) {
  const [hint, setHint] = useState<{ id: SetupItemId; text: string } | null>(null);
  const problems = setupProblems(setup);
  const instruments = missingInstruments(setup);
  const ready = pendulumReady(setup) && problems.length === 0;
  const bob = setup.bob ? BOBS[setup.bob] : null;
  const maxString = maxStringLength(setup.clampHeight, bob);

  const add = (id: SetupItemId, bobId?: BobId) => {
    const result = placeItem(setup, id, { bob: bobId });
    if ("error" in result) {
      setHint({ id, text: result.error });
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
    <aside className="side" aria-label="Сборка установки">
      <section className="panel">
        <h2>Оборудование</h2>
        <p className="lead">
          Берите оборудование со стола мышью и перетаскивайте на подсвеченное место. Порядок: штатив → муфта с лапкой → нить → груз, потом приборы. Снять прибор
          — потянуть его обратно на стол.
        </p>
        <div className="panel-body equip">
          {ITEMS.map((item) => {
            const on = installed(setup, item.id);
            return (
              <div key={item.id} className={on ? "equip-item on" : "equip-item"}>
                <div className="equip-row">
                  <span className="equip-icon">{item.id === "bob" && bob ? <BallIcon color={bob.color} /> : item.icon}</span>
                  <span className="equip-text">
                    <strong>
                      {item.name} <em className={on ? "equip-state on" : "equip-state"}>{on ? "на месте" : "на столе"}</em>
                    </strong>
                    <span>{item.text}</span>
                  </span>
                  {item.id === "bob" ? null : on ? (
                    <button type="button" className="btn secondary sm" onClick={() => remove(item.id)} aria-label={`Убрать: ${item.name}`}>
                      Убрать
                    </button>
                  ) : (
                    <button type="button" className="btn secondary sm" onClick={() => add(item.id)} aria-label={`Поставить: ${item.name}`}>
                      Поставить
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
                      <span>Высота точки подвеса над столом</span>
                      <span className="value">{Math.round(setup.clampHeight * 100)} см</span>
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
                      <span>Длина нити</span>
                      <span className="value">измерьте рулеткой</span>
                    </span>
                    <input
                      type="range"
                      min={STRING_MIN}
                      max={Math.max(STRING_MIN, maxString)}
                      step={0.005}
                      value={Math.min(setup.stringLength, maxString)}
                      onChange={(event) => onChange({ ...setup, stringLength: Number(event.target.value) })}
                      aria-valuetext="длина нити — измерьте её рулеткой"
                    />
                    <span className="ends">
                      <span>короче</span>
                      <span>длиннее</span>
                    </span>
                  </label>
                ) : null}

                {item.id === "bob" ? (
                  <div className="bobs" role="group" aria-label="Выбор груза">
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
                          <span>{setup.bob === id ? "подвешен · снять" : "подвесить"}</span>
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
        <h2>Проверка установки</h2>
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
            <p className="alert ok">Маятник собран. Шар можно оттянуть мышью прямо в 3D-окне.</p>
          )}
          {ready && instruments.length > 0 ? <p className="hint warn">Для измерений ещё нужны: {instruments.join("; ")}.</p> : null}
          {ready && !setup.protractor ? <p className="hint">Транспортир не обязателен, но без него вы не узнаете начальный угол.</p> : null}
          <button type="button" className="btn lg block" disabled={!ready} onClick={onNext}>
            К измерениям →
          </button>
        </div>
      </section>
    </aside>
  );
}
