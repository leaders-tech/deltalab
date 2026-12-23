/*
This file shows the settings page of any logged-in user: who you are (login, role, sign-up date), the site language,
and a password change.
The account "admin" has no password form: its password comes only from the ADMIN_PASSWORD secret.
An account made with Google has no password yet: the form then sets the first one without the current password.
Edit this file when a new personal setting is added.
Copy a settings card here when you add another setting.
*/

import { useState } from "react";
import { useAuth } from "../app/auth";
import { postJson } from "../shared/api";
import { FLAG_SVG } from "../shared/flags";
import { formatDate } from "../shared/projects";
import { ButtonArrow } from "../shared/icons";
import { roleName } from "../shared/roles";
import { LANGS, lang, setLang, t } from "../shared/i18n";

export function SettingsPage() {
  const { user, reload } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState<"" | "set" | "changed">("");
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  const secretPassword = user.username.toLowerCase() === "admin";
  const noPassword = user.has_password === false;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setDone("");
    if (next.length < 8) {
      setError(t("rules.passwordShort"));
      return;
    }
    if (next !== repeat) {
      setError(t("settings.newDiffer"));
      return;
    }
    setBusy(true);
    try {
      await postJson("/auth/change-password", { current_password: current, new_password: next });
      setCurrent("");
      setNext("");
      setRepeat("");
      setDone(noPassword ? "set" : "changed");
      if (noPassword) await reload?.();
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : t("settings.failed"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page narrow">
      <div className="page-head">
        <div>
          <h1>{t("common.settings")}</h1>
          <p>{t("settings.lead")}</p>
        </div>
      </div>

      <div className="shell cards-stack">
        <section className="settings-card" aria-labelledby="account-title">
          <h2 id="account-title">{t("settings.account")}</h2>
          <dl className="settings-list">
            <div>
              <dt>{t("common.username")}</dt>
              <dd>{user.username}</dd>
            </div>
            <div>
              <dt>{t("common.role")}</dt>
              <dd>{roleName(user)}</dd>
            </div>
            <div>
              <dt>{t("common.registered")}</dt>
              <dd>{formatDate(user.created_at)}</dd>
            </div>
          </dl>
        </section>

        <section className="settings-card" aria-labelledby="language-title">
          <h2 id="language-title">{t("settings.language")}</h2>
          <div className="lang-choices" role="group" aria-labelledby="language-title">
            {LANGS.map((item) => (
              <button
                key={item.id}
                type="button"
                lang={item.id}
                className={item.id === lang ? "btn sm" : "btn secondary sm"}
                aria-pressed={item.id === lang}
                onClick={() => item.id !== lang && setLang(item.id)}
              >
                <span className="flag" aria-hidden="true" dangerouslySetInnerHTML={{ __html: FLAG_SVG[item.id] }} />
                {item.name}
              </button>
            ))}
          </div>
          <p className="muted small">{t("settings.languageHint")}</p>
        </section>

        <section className="settings-card" aria-labelledby="password-title">
          <h2 id="password-title">{t("settings.password")}</h2>
          {secretPassword ? (
            <p className="muted">{t("settings.adminSecret")}</p>
          ) : (
            <form onSubmit={submit} noValidate>
              {noPassword ? (
                <p className="muted">{t("settings.noPassword", { name: user.username })}</p>
              ) : (
                <label className="field">
                  <span>{t("settings.current")}</span>
                  <input
                    className="input"
                    type="password"
                    autoComplete="current-password"
                    maxLength={128}
                    value={current}
                    onChange={(event) => setCurrent(event.target.value)}
                  />
                </label>
              )}
              <label className="field">
                <span>{t("settings.new")}</span>
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  maxLength={128}
                  value={next}
                  onChange={(event) => setNext(event.target.value)}
                />
              </label>
              <label className="field">
                <span>{t("settings.repeat")}</span>
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  maxLength={128}
                  value={repeat}
                  onChange={(event) => setRepeat(event.target.value)}
                />
              </label>
              <p className="muted small">{t("settings.hint")}</p>
              {error ? (
                <p role="alert" className="alert">
                  {error}
                </p>
              ) : null}
              {done ? (
                <p role="status" className="alert ok">
                  {done === "set" ? t("settings.passwordSet") : t("settings.changed")}
                </p>
              ) : null}
              <button className="btn arrow" type="submit" disabled={busy}>
                <span>{busy ? t("common.saving") : noPassword ? t("settings.setPassword") : t("settings.change")}</span>
                <ButtonArrow />
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
