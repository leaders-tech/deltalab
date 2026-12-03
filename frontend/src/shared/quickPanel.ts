/*
This file is the quick panel on the left: a button next to the logo opens a side panel with the account
(settings, all projects, the olympiad preparation), the names of the user's projects (a click opens the project), and, for admins,
the admin panel (users, reports). One module serves every page: the landing page (main.js) and the React app
(src/app/QuickPanel.tsx), so the panel looks and works the same everywhere.
Edit this file whenever a page or section is added, renamed, or removed on the site: the panel must list it too.
Do not copy this file. Add new links to quickSections() below.
*/

import "./quickPanel.css";
import { postJson } from "./api";
import { flagHtml } from "./flags";
import { roleName } from "./roles";
import type { ProjectSummary, User } from "./types";
import { LANGS, lang, setLang, t } from "./i18n";

export type QuickLink = { label: string; href: string };
export type QuickSection = { title: string; links: QuickLink[]; empty?: string };

/** Everything the panel shows, as plain data (easy to test). Projects come in the order the server gives (newest first). */
export function quickSections(user: User, projects: ProjectSummary[] | null): QuickSection[] {
  const sections: QuickSection[] = [
    {
      title: t("qp.account"),
      links: [
        { label: t("common.home"), href: "/" },
        { label: t("common.myProjects"), href: "/projects" },
        { label: t("common.olympiad"), href: "/olympiad" },
        { label: t("common.settings"), href: "/settings" },
        { label: t("auth.privacyLink"), href: "/privacy" },
      ],
    },
    {
      title: t("qp.projects"),
      links: (projects ?? []).map((project) => ({ label: project.title, href: `/projects/${project.id}` })),
      empty: projects === null ? t("common.loading") : t("qp.noProjects"),
    },
  ];
  if (user.is_admin) {
    sections.push({
      title: t("common.adminPanel"),
      links: [
        { label: t("common.users"), href: "/admin" },
        { label: t("common.reports"), href: "/admin/reports" },
      ],
    });
  }
  return sections;
}

type Options = {
  user: User;
  /** In the React app: move to an app page without reloading. Not given on the landing page. */
  navigate?: (href: string) => void;
  onLogout: () => Promise<void> | void;
};

const PANEL_ID = "quick-panel";

/** Puts the open button into `host` and the panel into <body>. Returns destroy() to remove both. */
export function mountQuickPanel(host: HTMLElement, options: Options): { destroy: () => void } {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "qp-open";
  button.setAttribute("aria-label", t("qp.open"));
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", PANEL_ID);
  button.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9.5 4.5v15" stroke="currentColor" stroke-width="1.6"/></svg>';
  host.append(button);

  const backdrop = document.createElement("div");
  backdrop.className = "qp-backdrop";
  backdrop.hidden = true;
  const panel = document.createElement("aside");
  panel.className = "qp";
  panel.id = PANEL_ID;
  panel.setAttribute("aria-label", t("qp.open"));
  panel.hidden = true;
  document.body.append(backdrop, panel);

  let projects: ProjectSummary[] | null = null;

  const render = () => {
    panel.replaceChildren();
    const head = document.createElement("div");
    head.className = "qp-head";
    const avatar = document.createElement("span");
    avatar.className = "qp-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = options.user.username.slice(0, 1).toUpperCase();
    const who = document.createElement("div");
    const name = document.createElement("strong");
    name.textContent = options.user.username;
    const role = document.createElement("span");
    role.textContent = roleName(options.user);
    who.append(name, role);
    const close = document.createElement("button");
    close.type = "button";
    close.className = "qp-close";
    close.setAttribute("aria-label", t("qp.close"));
    close.textContent = "×";
    close.addEventListener("click", () => setOpen(false));
    head.append(avatar, who, close);
    panel.append(head);

    for (const section of quickSections(options.user, projects)) {
      const nav = document.createElement("nav");
      nav.className = "qp-section";
      nav.setAttribute("aria-label", section.title);
      const title = document.createElement("h2");
      title.textContent = section.title;
      nav.append(title);
      if (section.links.length === 0 && section.empty) {
        const empty = document.createElement("p");
        empty.className = "qp-empty";
        empty.textContent = section.empty;
        nav.append(empty);
      }
      for (const link of section.links) {
        const a = document.createElement("a");
        a.href = link.href;
        a.textContent = link.label;
        if (location.pathname === link.href) a.setAttribute("aria-current", "page");
        a.addEventListener("click", (event) => {
          setOpen(false);
          // The landing page "/" is a separate HTML page: always a normal link there.
          if (options.navigate && link.href !== "/" && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
            event.preventDefault();
            options.navigate(link.href);
          }
        });
        nav.append(a);
      }
      panel.append(nav);
    }

    // Language: one button per language; the current one is marked. A new choice reloads the page.
    const langs = document.createElement("div");
    langs.className = "qp-section qp-langs";
    langs.setAttribute("role", "group");
    langs.setAttribute("aria-label", t("lang.label"));
    const langTitle = document.createElement("h2");
    langTitle.textContent = t("lang.label");
    langs.append(langTitle);
    for (const item of LANGS) {
      const choice = document.createElement("button");
      choice.type = "button";
      choice.lang = item.id;
      choice.innerHTML = flagHtml(item.id);
      choice.append(item.name);
      choice.setAttribute("aria-pressed", String(item.id === lang));
      choice.addEventListener("click", () => {
        if (item.id !== lang) setLang(item.id);
      });
      langs.append(choice);
    }
    panel.append(langs);

    const logout = document.createElement("button");
    logout.type = "button";
    logout.className = "qp-logout";
    logout.textContent = t("common.logout");
    logout.addEventListener("click", () => {
      setOpen(false);
      void options.onLogout();
    });
    panel.append(logout);
  };

  const loadProjects = async () => {
    try {
      const data = await postJson<{ projects: ProjectSummary[] }>("/projects/list");
      projects = data.projects;
    } catch {
      projects = [];
    }
    if (panel.hidden) return;
    // Drawing again replaces the links: keep the keyboard focus on the same link.
    const focused = panel.contains(document.activeElement) ? document.activeElement?.getAttribute("href") : null;
    render();
    if (focused) panel.querySelector<HTMLElement>(`a[href="${focused}"]`)?.focus();
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      setOpen(false);
      button.focus();
    }
  };

  function setOpen(open: boolean) {
    if (open === (button.getAttribute("aria-expanded") === "true")) return;
    panel.hidden = !open;
    backdrop.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    if (open) {
      render();
      void loadProjects();
      document.addEventListener("keydown", onKey);
      panel.querySelector<HTMLElement>("a")?.focus();
    } else {
      document.removeEventListener("keydown", onKey);
    }
  }

  button.addEventListener("click", () => setOpen(button.getAttribute("aria-expanded") !== "true"));
  backdrop.addEventListener("click", () => setOpen(false));

  return {
    destroy() {
      document.removeEventListener("keydown", onKey);
      button.remove();
      backdrop.remove();
      panel.remove();
    },
  };
}
