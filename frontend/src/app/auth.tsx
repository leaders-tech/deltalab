/*
This file keeps the frontend auth state, sign-up and login helpers, and session loading logic.
Edit this file when login, logout, refresh, or current-user browser behavior changes.
Copy the provider and hook pattern here when you add another small shared frontend context.
*/

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, postJson } from "../shared/api";
import type { User } from "../shared/types";
import { t } from "../shared/i18n";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Load the current user again, for example after the first password of a Google account is set. */
  reload?: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** The backend sets a small non-secret cookie on login. Without it nobody is logged in, so there is nothing to ask. */
function hasSessionMarker(): boolean {
  return document.cookie.split(";").some((part) => part.trim().startsWith("deltalab_session="));
}

async function loadCurrentUser(): Promise<User | null> {
  if (!hasSessionMarker()) {
    return null;
  }
  try {
    const data = await postJson<{ user: User }>("/auth/me");
    return data.user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      try {
        await postJson<{ user: User }>("/auth/refresh");
        const refreshed = await postJson<{ user: User }>("/auth/me");
        return refreshed.user;
      } catch (refreshError) {
        if (refreshError instanceof ApiError && refreshError.status === 401) {
          return null;
        }
        throw refreshError;
      }
    }
    throw error;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const didLoadSession = useRef(false);

  useEffect(() => {
    if (didLoadSession.current) {
      return;
    }
    didLoadSession.current = true;
    loadCurrentUser()
      .then(setUser)
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : t("auth.sessionLoadFailed")))
      .finally(() => setLoading(false));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      async login(username: string, password: string) {
        const data = await postJson<{ user: User }>("/auth/login", { username, password });
        setError("");
        setUser(data.user);
      },
      async register(username: string, password: string) {
        const data = await postJson<{ user: User }>("/auth/register", { username, password });
        setError("");
        setUser(data.user);
      },
      async logout() {
        await postJson<{ logged_out: boolean }>("/auth/logout");
        setUser(null);
      },
      async reload() {
        setUser(await loadCurrentUser());
      },
    }),
    [loading, user],
  );

  return (
    <AuthContext.Provider value={value}>
      {error ? (
        <p role="alert" className="alert">
          {error}
        </p>
      ) : null}
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}

export { AuthContext };
