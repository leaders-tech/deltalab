/*
This file puts the quick panel (src/shared/quickPanel.ts) into the React app: the button sits left of the logo
in the top bar and in the lab bar. Links to app pages move without a page reload. It is the only account menu: the
"Мой аккаунт" button on the right was removed (#54).
Edit this file only when the way the app mounts the panel changes; the panel's links live in quickPanel.ts.
Do not copy this file.
*/

import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { mountQuickPanel } from "../shared/quickPanel";
import { useAuth } from "./auth";

/** `onLogout` is the page's own logout (the app shows an error when it fails, #54); without it the panel logs out quietly. */
export function QuickPanel({ onLogout }: { onLogout?: () => void } = {}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const host = useRef<HTMLSpanElement>(null);
  // The latest functions, so the panel is not rebuilt on every render.
  const actions = useRef({ navigate, logout, onLogout });
  actions.current = { navigate, logout, onLogout };

  useEffect(() => {
    if (!user || !host.current) return;
    const panel = mountQuickPanel(host.current, {
      user,
      navigate: (href) => actions.current.navigate(href),
      onLogout: () => {
        if (actions.current.onLogout) actions.current.onLogout();
        else actions.current.logout().catch(() => undefined);
      },
    });
    return () => panel.destroy();
  }, [user]);

  return user ? <span ref={host} className="qp-host" /> : null;
}
