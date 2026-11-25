/*
This file shows the admin-only page: every registered user, their role, and how many projects each one has.
The main admins ("admin" and "dnxsqw") also give and take admin rights here; other admins only see the list.
It is the first tab of the admin panel (see AdminTabs.tsx); the second tab is the report log.
Edit this file when the admin page, the user list, or the role rules change.
Copy this file as a starting point when you add another admin-only page.
*/

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../app/auth";
import { postJson } from "../shared/api";
import type { User } from "../shared/types";
import { formatDate } from "../shared/projects";
import { AdminTabs } from "./AdminTabs";
import { roleName } from "../shared/roles";

export { roleName };

export function AdminPage() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const canManage = Boolean(me?.is_owner);

  const load = useCallback(async () => {
    try {
      const data = await postJson<{ users: User[] }>("/admin/users/list");
      setUsers(data.users);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Не удалось загрузить пользователей.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setAdmin = async (target: User, isAdmin: boolean) => {
    if (!isAdmin && !window.confirm(`Забрать админку у ${target.username}?`)) {
      return;
    }
    setError("");
    setBusyId(target.id);
    try {
      const data = await postJson<{ user: User }>("/admin/users/set-admin", { id: target.id, is_admin: isAdmin });
      setUsers((current) => current.map((item) => (item.id === target.id ? { ...item, ...data.user } : item)));
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Не удалось изменить роль.");
    } finally {
      setBusyId(null);
    }
  };

  const admins = users.filter((user) => user.is_admin).length;

  return (
    <main className="page">
      <AdminTabs />
      <div className="page-head">
        <div>
          <h1>Пользователи</h1>
          <p>
            Всего: {users.length}, из них админов: {admins}. Пароли хранятся только в виде хеша.
          </p>
        </div>
      </div>
      <p className="admin-roles-note">
        {canManage
          ? "Админы видят пользователей и репорты и отмечают репорты исправленными. Назначать админов и удалять можете только вы как главный админ."
          : "Вы админ: можете смотреть пользователей и репорты. Назначать админов и удалять может только главный админ."}
      </p>
      {error ? (
        <p role="alert" className="alert">
          {error}
        </p>
      ) : null}
      <div className="admin-table table-scroll">
        <table className="data">
          <thead>
            <tr>
              <th>Логин</th>
              <th>Роль</th>
              <th>Проектов</th>
              <th>Зарегистрирован</th>
              {canManage ? <th>Права</th> : null}
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>{user.username}</td>
                <td>{roleName(user)}</td>
                <td>{user.project_count ?? 0}</td>
                <td>{formatDate(user.created_at)}</td>
                {canManage ? (
                  <td>
                    {user.is_owner ? null : user.is_admin ? (
                      <button
                        className="btn secondary sm"
                        type="button"
                        disabled={busyId === user.id}
                        aria-label={`Забрать админку у ${user.username}`}
                        onClick={() => void setAdmin(user, false)}
                      >
                        Забрать админку
                      </button>
                    ) : (
                      <button
                        className="btn sm"
                        type="button"
                        disabled={busyId === user.id}
                        aria-label={`Сделать админом ${user.username}`}
                        onClick={() => void setAdmin(user, true)}
                      >
                        Сделать админом
                      </button>
                    )}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
