/*
This file shows the tabs at the top of "Мои проекты" and of the olympiad preparation: "Проекты" (/projects) and
"Обучение" (/olympiad). Projects and learning are two separate pages (report #41); the tabs switch between them.
Edit this file when a learning section or another main page joins these tabs.
Copy this file as a starting point for tabs between other pages.
*/

import { NavLink } from "react-router-dom";
import { t } from "../shared/i18n";

export function SectionTabs() {
  return (
    <nav className="section-tabs" aria-label={t("tabs.label")}>
      <NavLink to="/projects" end>
        {t("tabs.projects")}
      </NavLink>
      <NavLink to="/olympiad">{t("tabs.learning")}</NavLink>
    </nav>
  );
}
