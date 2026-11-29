/*
This file is the "Мой аккаунт" button in the top bar with its drop-down list: my projects, settings,
the admin panel (users and reports, only for admins), and logout.
Edit this file when an account link is added or the drop-down behaviour changes.
Copy the outside-click and Escape handling here when another small drop-down is needed.
*/

import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import { roleName } from "../shared/roles";
import { t } from "../shared/i18n";

export function AccountMenu({ onLogout }: { onLogout: () => void }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const location = useLocation();

  // A click on a link moves to another page: close the list then.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!user) return null;

  return (
    <div className="account" ref={box}>
      <button
        ref={button}
        type="button"
        className="account-btn"
        aria-label={t("account.button")}
        aria-expanded={open}
        aria-controls="account-list"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="avatar" aria-hidden="true">
          {user.username.slice(0, 1).toUpperCase()}
        </span>
        <span className="account-label">{t("account.button")}</span>
        <svg className="chev" viewBox="0 0 12 12" aria-hidden="true">
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open ? (
        <div className="account-list" id="account-list">
          <div className="account-who">
            <strong>{user.username}</strong>
            <span>{roleName(user)}</span>
          </div>
          <NavLink to="/projects" end>
            {t("common.myProjects")}
          </NavLink>
          <NavLink to="/settings">{t("common.settings")}</NavLink>
          {user.is_admin ? <NavLink to="/admin">{t("common.adminPanel")}</NavLink> : null}
          <hr />
          <button type="button" onClick={onLogout}>
            {t("common.logout")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
