/*
This file shows the privacy page /privacy: what the site keeps about a user and why. Open to everyone, no login needed.
Google asks for this page because of "Войти через Google" (its address is in the Google Cloud Console, Branding).
Edit this file (and the privacy.* texts in every language) whenever the site starts or stops keeping some data.
Do not copy this file. Keep one privacy page.
*/

import { t } from "../shared/i18n";

const SECTIONS = ["account", "work", "reports", "cookies", "share", "delete"] as const;

export function PrivacyPage() {
  return (
    <main className="page narrow privacy">
      <div className="page-head">
        <div>
          <h1>{t("privacy.title")}</h1>
          <p>{t("privacy.lead")}</p>
        </div>
      </div>
      <div className="shell cards-stack">
        {SECTIONS.map((section) => (
          <section key={section} className="settings-card" aria-labelledby={`privacy-${section}`}>
            <h2 id={`privacy-${section}`}>{t(`privacy.${section}Title`)}</h2>
            <p>{t(`privacy.${section}`)}</p>
          </section>
        ))}
      </div>
      <p className="muted small">{t("privacy.updated")}</p>
    </main>
  );
}
