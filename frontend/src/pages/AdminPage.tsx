/*
This file shows the admin-only page: every registered user, their role, and how many projects each one has.
The main admins ("admin" and "dnxsqw") also give and take admin rights here. Any admin deletes a student's account;
another admin's account only the main admin; main admins and your own account have no delete button.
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
import { t } from "../shared/i18n";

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
      setError(loadError instanceof Error ? loadError.message : t("admin.loadFailed"));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setAdmin = async (target: User, isAdmin: boolean) => {
    if (!isAdmin && !window.confirm(t("admin.revokeConfirm", { name: target.username }))) {
      return;
    }
    setError("");
    setBusyId(target.id);
    try {
      const data = await postJson<{ user: User }>("/admin/users/set-admin", { id: target.id, is_admin: isAdmin });
      setUsers((current) => current.map((item) => (item.id === target.id ? { ...item, ...data.user } : item)));
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : t("admin.roleFailed"));
    } finally {
      setBusyId(null);
    }
  };

  const canDelete = (target: User) => !target.is_owner && target.id !== me?.id && (!target.is_admin || canManage);

  const remove = async (target: User) => {
    if (!window.confirm(t("admin.deleteConfirm", { name: target.username }))) {
      return;
    }
    setError("");
    setBusyId(target.id);
    try {
      await postJson<{ deleted: boolean }>("/admin/users/delete", { id: target.id });
      setUsers((current) => current.filter((item) => item.id !== target.id));
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : t("admin.deleteFailed"));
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
          <h1>{t("common.users")}</h1>
          <p>{t("admin.total", { total: users.length, admins })}</p>
        </div>
      </div>
      <p className="admin-roles-note">{canManage ? t("admin.ownerNote") : t("admin.adminNote")}</p>
      {error ? (
        <p role="alert" className="alert">
          {error}
        </p>
      ) : null}
      <div className="admin-table table-scroll">
        <table className="data">
          <thead>
            <tr>
              <th>{t("common.username")}</th>
              <th>{t("common.role")}</th>
              <th>{t("admin.projects")}</th>
              <th>{t("common.registered")}</th>
              {canManage ? <th>{t("admin.rights")}</th> : null}
              <th>{t("admin.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>
                  {user.username}
                  {user.has_google ? <span className="badge admin-google">{t("admin.googleBadge")}</span> : null}
                </td>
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
                        aria-label={t("admin.revokeNamed", { name: user.username })}
                        onClick={() => void setAdmin(user, false)}
                      >
                        {t("admin.revoke")}
                      </button>
                    ) : (
                      <button
                        className="btn sm"
                        type="button"
                        disabled={busyId === user.id}
                        aria-label={t("admin.grantNamed", { name: user.username })}
                        onClick={() => void setAdmin(user, true)}
                      >
                        {t("admin.grant")}
                      </button>
                    )}
                  </td>
                ) : null}
                <td>
                  {canDelete(user) ? (
                    <button
                      className="btn danger sm"
                      type="button"
                      disabled={busyId === user.id}
                      aria-label={t("admin.deleteNamed", { name: user.username })}
                      onClick={() => void remove(user)}
                    >
                      {t("admin.delete")}
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
