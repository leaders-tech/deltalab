/*
This file builds the app routes: sign-up, login, the project list, the lab, the olympiad preparation
(/olympiad and one topic /olympiad/:topicId), settings, and the admin panel (users and the report log). A logged-in user reaches them from the "Мой аккаунт" drop-down (AccountMenu.tsx).
Every page, the lab included, also gets the "Сообщить о проблеме" button in the corner.
The landing page at "/" is a separate plain HTML page (index.html + src/landing), not part of this React app.
Edit this file when top-level pages, navigation, or auth guard behavior changes.
Copy the route pattern here when you add another top-level page.
*/

import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Suspense, lazy, useState } from "react";
import { useAuth } from "./auth";
import { LoginPage } from "../pages/LoginPage";
import { RegisterPage } from "../pages/RegisterPage";
import { ProjectsPage } from "../pages/ProjectsPage";
import { OlympiadPage } from "../pages/OlympiadPage";
import { AdminPage } from "../pages/AdminPage";
import { ReportsPage } from "../pages/ReportsPage";
import { SettingsPage } from "../pages/SettingsPage";
import { AccountMenu } from "./AccountMenu";
import { NotFoundPage } from "../pages/NotFoundPage";
import { PrivacyPage } from "../pages/PrivacyPage";
import { LogoFull } from "../shared/icons";
import { ProblemReport } from "../shared/ProblemReport";
import { QuickPanel } from "./QuickPanel";
import { t } from "../shared/i18n";
import { LangSelect } from "../shared/LangSelect";

// The lab brings three.js (about 0.5 MB), so it is loaded only when a project is opened.
const LabPage = lazy(() => import("../pages/LabPage").then((module) => ({ default: module.LabPage })));
// A topic of the olympiad preparation also brings three.js (its equipment is in 3D).
const OlympiadTopicPage = lazy(() => import("../pages/OlympiadTopicPage").then((module) => ({ default: module.OlympiadTopicPage })));

function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const [error, setError] = useState("");

  const onLogout = async () => {
    setError("");
    try {
      await logout();
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : t("app.logoutFailed"));
    }
  };

  return (
    <>
      <header className="topnav">
        <div className="topnav-in">
          <div className="topnav-left">
            {/* The quick panel on the left: account, project names, admin panel (src/shared/quickPanel.ts). */}
            <QuickPanel />
            {/* The landing page is a separate HTML page, so this is a normal link, not a router link. */}
            <a className="logo" href="/">
              <LogoFull className="logo-full" />
            </a>
          </div>
          <nav aria-label={t("common.mainNav")}>
            <LangSelect />
            {user ? (
              <AccountMenu onLogout={() => void onLogout()} />
            ) : (
              <>
                <NavLink to="/login">{t("common.login")}</NavLink>
                <Link className="btn sm" to="/register">
                  {t("nav.register")}
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      {error ? (
        <p role="alert" className="alert" style={{ margin: 16 }}>
          {error}
        </p>
      ) : null}
      {children}
    </>
  );
}

function Loading() {
  return <p className="center-note">{t("common.loading")}</p>;
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <Loading />;
  }
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <>{children}</>;
}

function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <Loading />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!user.is_admin) {
    return <Navigate to="/projects" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <>
      <AppRoutes />
      {/* The report button is in the corner of every page, the lab included. */}
      <ProblemReport />
    </>
  );
}

function AppRoutes() {
  return (
    <Routes>
      {/* The lab fills the whole screen and has its own top bar. */}
      <Route
        path="/projects/:projectId"
        element={
          <RequireAuth>
            <Suspense fallback={<Loading />}>
              <LabPage />
            </Suspense>
          </RequireAuth>
        }
      />
      <Route path="*" element={<LayoutRoutes />} />
    </Routes>
  );
}

function LayoutRoutes() {
  return (
    <Layout>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route
          path="/projects"
          element={
            <RequireAuth>
              <ProjectsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/olympiad"
          element={
            <RequireAuth>
              <OlympiadPage />
            </RequireAuth>
          }
        />
        <Route
          path="/olympiad/:topicId"
          element={
            <RequireAuth>
              <Suspense fallback={<Loading />}>
                <OlympiadTopicPage />
              </Suspense>
            </RequireAuth>
          }
        />
        <Route
          path="/settings"
          element={
            <RequireAuth>
              <SettingsPage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <RequireAdmin>
              <ReportsPage />
            </RequireAdmin>
          }
        />
        <Route path="/app" element={<Navigate to="/projects" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
}
