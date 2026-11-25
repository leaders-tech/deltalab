/*
This file shows the tabs at the top of the admin panel: users and reports. Both admin pages render it first.
Edit this file when a page is added to the admin panel.
Copy a tab line here when you add another admin page.
*/

import { NavLink } from "react-router-dom";

export function AdminTabs() {
  return (
    <nav className="admin-tabs" aria-label="Панель админа">
      <span className="label">Панель админа</span>
      <NavLink to="/admin" end>
        Пользователи
      </NavLink>
      <NavLink to="/admin/reports">Репорты</NavLink>
    </nav>
  );
}
