/*
This file shows the sign-up page: a username and a password, then the user lands on the project list.
Below the form is the "Войти через Google" button: a Google account gets its own login without a form.
Edit this file when sign-up fields, checks, or the redirect after sign-up change.
Copy this file as a starting point when you add another form page with checks in the browser.
*/

import { useActionState, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../app/auth";
import { checkSignUp, safeNext } from "../shared/authRules";
import { GoogleSignIn } from "../shared/GoogleSignIn";
import { ButtonArrow } from "../shared/icons";
import { t } from "../shared/i18n";

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, registerAction, busy] = useActionState(async () => {
    const problem = checkSignUp(username.trim(), password, repeat);
    if (problem) {
      return problem;
    }
    try {
      await register(username.trim(), password);
      navigate(next, { replace: true });
      return "";
    } catch (submitError) {
      return submitError instanceof Error ? submitError.message : t("register.failed");
    }
  }, "");

  if (user) {
    return <Navigate to={next} replace />;
  }

  return (
    <div className="auth-wrap">
      <section className="auth-card">
        <h1>{t("register.title")}</h1>
        <p className="lead">{t("register.lead")}</p>
        <form action={registerAction} noValidate>
          <div className="field">
            <label className="field">
              <span>{t("common.username")}</span>
              <input
                className="input"
                autoComplete="username"
                autoFocus
                autoCapitalize="none"
                spellCheck={false}
                maxLength={32}
                onChange={(event) => setUsername(event.target.value)}
                value={username}
                aria-describedby="username-hint"
              />
            </label>
            <small id="username-hint" className="muted small">
              {t("register.usernameHint")}
            </small>
          </div>
          <div className="field">
            <label className="field">
              <span>{t("common.password")}</span>
              <input
                className="input"
                autoComplete="new-password"
                maxLength={128}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                value={password}
                aria-describedby="password-hint"
              />
            </label>
            <small id="password-hint" className="muted small">
              {t("register.passwordHint")}
            </small>
          </div>
          <label className="field">
            <span>{t("register.repeat")}</span>
            <input
              className="input"
              autoComplete="new-password"
              maxLength={128}
              onChange={(event) => setRepeat(event.target.value)}
              type="password"
              value={repeat}
            />
          </label>
          {error ? (
            <p role="alert" className="alert">
              {error}
            </p>
          ) : null}
          <button className="btn arrow block" disabled={busy} type="submit">
            <span>{busy ? t("register.busy") : t("register.submit")}</span>
            <ButtonArrow />
          </button>
        </form>
        <GoogleSignIn />
        <p className="auth-foot">
          {t("register.haveAccount")} <Link to={`/login${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`}>{t("common.login")}</Link>
        </p>
      </section>
    </div>
  );
}
