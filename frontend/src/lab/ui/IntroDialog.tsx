/*
This file is the foreword of the pendulum lab (#48), as on the first sheet of an olympiad experimental round: the task,
the equipment, the order of work and what to hand in. It opens by itself until it is read (LabState.intro) and again
from the "Задание" button in the top bar. Closing it plays a short animation, then the lab opens.
Edit this file when the task, the equipment or the order of work of the pendulum lab change.
Copy this file as a starting point for the foreword of another experiment.
*/

import { useEffect, useRef, useState } from "react";
import { TexText } from "../../shared/Tex";
import { t, type Key } from "../../shared/i18n";

const EQUIPMENT: Key[] = ["lab.intro.eq1", "lab.intro.eq2", "lab.intro.eq3", "lab.intro.eq4", "lab.intro.eq5", "lab.intro.eq6"];
const STEPS: Key[] = ["lab.intro.step1", "lab.intro.step2", "lab.intro.step3", "lab.intro.step4"];
/** As long as the closing animation in app.css (.intro-card.closing). */
const CLOSE_MS = 320;

type Props = { onClose: () => void };

export function IntroDialog({ onClose }: Props) {
  const [closing, setClosing] = useState(false);
  const startRef = useRef<HTMLButtonElement | null>(null);

  const close = () => {
    if (closing) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      onClose();
      return;
    }
    setClosing(true);
    window.setTimeout(onClose, CLOSE_MS);
  };

  useEffect(() => {
    startRef.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className={closing ? "intro-overlay closing" : "intro-overlay"}>
      <section className={closing ? "intro-card closing" : "intro-card"} role="dialog" aria-modal="true" aria-labelledby="intro-title">
        <p className="intro-kicker">{t("lab.intro.kicker")}</p>
        <h1 id="intro-title">{t("lab.intro.title")}</h1>
        <h2>{t("lab.intro.taskTitle")}</h2>
        <p>
          <TexText text={t("lab.intro.task")} />
        </p>
        <h2>{t("lab.intro.equipmentTitle")}</h2>
        <ul>
          {EQUIPMENT.map((key) => (
            <li key={key}>
              <TexText text={t(key)} />
            </li>
          ))}
        </ul>
        <h2>{t("lab.intro.stepsTitle")}</h2>
        <ol>
          {STEPS.map((key) => (
            <li key={key}>
              <TexText text={t(key)} />
            </li>
          ))}
        </ol>
        <p className="muted small">{t("lab.intro.note")}</p>
        <div className="intro-actions">
          <button ref={startRef} type="button" className="btn lg" onClick={close}>
            {t("lab.intro.start")}
          </button>
        </div>
      </section>
    </div>
  );
}
