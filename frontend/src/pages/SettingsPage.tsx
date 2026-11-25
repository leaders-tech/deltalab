/*
This file shows the settings page of any logged-in user: who you are (login, role, sign-up date) and a password change.
The account "admin" has no password form: its password comes only from the ADMIN_PASSWORD secret.
Edit this file when a new personal setting is added.
Copy a settings card here when you add another setting.
*/

import { useState } from "react";
import { useAuth } from "../app/auth";
import { postJson } from "../shared/api";
import { formatDate } from "../shared/projects";
import { roleName } from "../shared/roles";

export function SettingsPage() {
  const { user } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  const secretPassword = user.username.toLowerCase() === "admin";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setDone(false);
    if (next.length < 8) {
      setError("Пароль должен быть не короче 8 символов.");
      return;
    }
    if (next !== repeat) {
      setError("Новые пароли не совпадают.");
      return;
    }
    setBusy(true);
    try {
      await postJson("/auth/change-password", { current_password: current, new_password: next });
      setCurrent("");
      setNext("");
      setRepeat("");
      setDone(true);
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : "Не удалось сменить пароль.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page narrow">
      <div className="page-head">
        <div>
          <h1>Настройки</h1>
          <p>Ваш аккаунт в DeltaLab.</p>
        </div>
      </div>

      <section className="settings-card" aria-labelledby="account-title">
        <h2 id="account-title">Аккаунт</h2>
        <dl className="settings-list">
          <div>
            <dt>Логин</dt>
            <dd>{user.username}</dd>
          </div>
          <div>
            <dt>Роль</dt>
            <dd>{roleName(user)}</dd>
          </div>
          <div>
            <dt>Зарегистрирован</dt>
            <dd>{formatDate(user.created_at)}</dd>
          </div>
        </dl>
      </section>

      <section className="settings-card" aria-labelledby="password-title">
        <h2 id="password-title">Пароль</h2>
        {secretPassword ? (
          <p className="muted">Пароль этого аккаунта задаётся секретом ADMIN_PASSWORD на tlfpaas. Здесь его сменить нельзя.</p>
        ) : (
          <form onSubmit={submit} noValidate>
            <label className="field">
              <span>Текущий пароль</span>
              <input
                className="input"
                type="password"
                autoComplete="current-password"
                maxLength={128}
                value={current}
                onChange={(event) => setCurrent(event.target.value)}
              />
            </label>
            <label className="field">
              <span>Новый пароль</span>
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
              <span>Новый пароль ещё раз</span>
              <input
                className="input"
                type="password"
                autoComplete="new-password"
                maxLength={128}
                value={repeat}
                onChange={(event) => setRepeat(event.target.value)}
              />
            </label>
            <p className="muted small">Не короче 8 символов. На других устройствах после смены пароля нужно будет войти заново.</p>
            {error ? (
              <p role="alert" className="alert">
                {error}
              </p>
            ) : null}
            {done ? (
              <p role="status" className="alert ok">
                Пароль изменён.
              </p>
            ) : null}
            <button className="btn" type="submit" disabled={busy}>
              {busy ? "Сохраняем…" : "Сменить пароль"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
