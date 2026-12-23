/*
This file shows the page for addresses that do not exist in the app.
Edit this file when the "page not found" text or its links change.
Do not copy this file. Keep one catch-all page for unknown addresses.
*/

import { Link } from "react-router-dom";
import { ButtonArrow } from "../shared/icons";
import { t } from "../shared/i18n";

export function NotFoundPage() {
  return (
    <div className="auth-wrap">
      <section className="auth-card auth-note">
        <h1>{t("notFound.title")}</h1>
        <p className="lead">{t("notFound.lead")}</p>
        <Link className="btn arrow" to="/projects">
          <span>{t("common.toMyProjects")}</span>
          <ButtonArrow />
        </Link>
      </section>
    </div>
  );
}
