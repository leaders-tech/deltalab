/*
This file shows the login page and sends the username and password to the backend.
Edit this file when login UI, login errors, or the redirect after login changes.
Copy this file as a starting point when you add another simple form page.
*/

import { useActionState, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../app/auth";
import { safeNext } from "../shared/authRules";
import { t } from "../shared/i18n";

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  // React 19 form action: `error` is what the action returned last time, `busy` is true while it runs.
  const [error, loginAction, busy] = useActionState(async () => {
    try {
      await login(username.trim(), password);
      navigate(next, { replace: true });
      return "";
    } catch (submitError) {
      return submitError instanceof Error ? submitError.message : t("login.failed");
    }
  }, "");

  if (user) {
    return <Navigate to={next} replace />;
  }

  return (
    <div className="auth-wrap">
      <section className="auth-card">
        <h1>{t("login.title")}</h1>
        <p className="lead">{t("login.lead")}</p>
        <form action={loginAction}>
          <label className="field">
            <span>{t("common.username")}</span>
            <input className="input" autoComplete="username" autoFocus required onChange={(event) => setUsername(event.target.value)} value={username} />
          </label>
          <label className="field">
            <span>{t("common.password")}</span>
            <input
              className="input"
              autoComplete="current-password"
              required
              onChange={(event) => setPassword(event.target.value)}
              type="password"
              value={password}
            />
          </label>
          {error ? (
            <p role="alert" className="alert">
              {error}
            </p>
          ) : null}
          <button className="btn lg block" disabled={busy} type="submit">
            {busy ? t("login.busy") : t("common.login")}
          </button>
        </form>
        <p className="auth-foot">
          {t("login.noAccount")} <Link to={`/register${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`}>{t("login.toRegister")}</Link>
        </p>
      </section>
    </div>
  );
}
