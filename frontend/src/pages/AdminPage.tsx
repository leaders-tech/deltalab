/*
This file shows the admin-only page: every registered user and how many projects each one has.
Edit this file when the admin page or the admin user list changes.
Copy this file as a starting point when you add another admin-only page.
*/

import { useEffect, useState } from "react";
import { postJson } from "../shared/api";
import type { User } from "../shared/types";
import { formatDate } from "../shared/projects";

export function AdminPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    postJson<{ users: User[] }>("/admin/users/list")
      .then((data) => setUsers(data.users))
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Не удалось загрузить пользователей."));
  }, []);

  return (
    <main className="page">
      <div className="page-head">
        <div>
          <h1>Пользователи</h1>
          <p>Всего: {users.length}. Пароли хранятся только в виде хеша.</p>
        </div>
      </div>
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
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>{user.username}</td>
                <td>{user.is_admin ? "админ" : "ученик"}</td>
                <td>{user.project_count ?? 0}</td>
                <td>{formatDate(user.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
