/*
This file shows the tabs at the top of the admin panel: users and reports. Both admin pages render it first.
Edit this file when a page is added to the admin panel.
Copy a tab line here when you add another admin page.
*/

import { NavLink } from "react-router-dom";
import { t } from "../shared/i18n";

export function AdminTabs() {
  return (
    <nav className="admin-tabs" aria-label={t("common.adminPanel")}>
      <span className="label">{t("common.adminPanel")}</span>
      <NavLink to="/admin" end>
        {t("common.users")}
      </NavLink>
      <NavLink to="/admin/reports">{t("common.reports")}</NavLink>
    </nav>
  );
}
