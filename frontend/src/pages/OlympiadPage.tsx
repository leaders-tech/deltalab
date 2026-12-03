/*
This file shows "Подготовка к экспериментальной части олимпиад по физике": the list of topics (one per paragraph of
the book by A. I. Slobodyanyuk). The page is opened by a button on "Мои проекты" and from the quick panel.
Edit this file when the look of the topic list changes. The topics themselves are listed in src/olympiad/topics.ts.
Copy this file as a starting point for another logged-in list page.
*/

import { Link } from "react-router-dom";
import { OLYMPIAD_TOPICS } from "../olympiad/topics";
import { t } from "../shared/i18n";

export function OlympiadPage() {
  return (
    <main className="page">
      <div className="page-head">
        <div>
          <Link to="/projects" className="olymp-back">
            ← {t("common.toMyProjects")}
          </Link>
          <h1>{t("olymp.title")}</h1>
          <p>{t("olymp.lead")}</p>
        </div>
      </div>

      <div className="project-grid">
        {OLYMPIAD_TOPICS.map((topic) => (
          <article key={topic.id} className="project-card olymp-topic">
            <span className="badge accent">{t("olymp.section", { n: topic.section })}</span>
            <h3>
              {/* The link stretches over the whole card (see .card-link in app.css). */}
              <Link className="card-link" to={`/olympiad/${topic.id}`}>
                {topic.title}
              </Link>
            </h3>
            <p className="olymp-topic-text">{topic.text}</p>
            <div className="meta">
              <span>{t("olymp.equipment", { list: topic.equipment })}</span>
            </div>
          </article>
        ))}
      </div>

      <p className="muted small olymp-source">{t("olymp.source")}</p>
    </main>
  );
}
