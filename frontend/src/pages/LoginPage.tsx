/*
This file shows the login page and sends the username and password to the backend.
Edit this file when login UI, login errors, or the redirect after login changes.
Copy this file as a starting point when you add another simple form page.
*/

import { useActionState, useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../app/auth";
import { safeNext } from "../shared/authRules";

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
      return submitError instanceof Error ? submitError.message : "Не удалось войти.";
    }
  }, "");

  if (user) {
    return <Navigate to={next} replace />;
  }

  return (
    <div className="auth-wrap">
      <section className="auth-card">
        <h1>Вход</h1>
        <p className="lead">Ваши проекты и измерения ждут вас.</p>
        <form action={loginAction}>
          <label className="field">
            <span>Логин</span>
            <input className="input" autoComplete="username" autoFocus required onChange={(event) => setUsername(event.target.value)} value={username} />
          </label>
          <label className="field">
            <span>Пароль</span>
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
            {busy ? "Входим…" : "Войти"}
          </button>
        </form>
        <p className="auth-foot">
          Нет аккаунта? <Link to={`/register${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`}>Зарегистрироваться</Link>
        </p>
      </section>
    </div>
  );
}
