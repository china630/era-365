"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ORCH_SESSION_MARKER,
  notifyOrchSessionExpired,
  orchFetch,
  orchLogout,
  refreshOrchAccessToken,
  subscribeOrchSession,
} from "./orch-api";
import { isBarePublicWebPath } from "./public-routes";

export type OrchUser = {
  id: string;
  email: string;
  organizationId: string | null;
  role?: string | null;
  isSuperAdmin?: boolean;
  isOwner?: boolean;
  permissions?: string[];
};

export type MembershipRow = {
  organizationId: string;
  organizationName: string | null;
  role: string;
  isOwner: boolean;
  isHome?: boolean;
  operatingMode?: string | null;
  parentOrgId?: string | null;
};

type AuthContextValue = {
  ready: boolean;
  /** `ORCH_SESSION_MARKER` when httpOnly session is active — not a JWT. */
  token: string | null;
  user: OrchUser | null;
  memberships: MembershipRow[];
  permissions: string[];
  can: (permission: string) => boolean;
  login: (user: OrchUser) => void;
  logout: () => void;
  switchOrganization: (organizationId: string) => Promise<void>;
  setHomeOrganization: (organizationId: string) => Promise<void>;
  refreshMemberships: () => Promise<void>;
  /** @deprecated Tokens are httpOnly-only; updates user from cookie session. */
  applyAccessToken: (_accessToken: string, _refreshToken?: string | null) => void;
};

function redirectToLoginIfAppShell(): void {
  if (typeof window === "undefined") return;
  const pathname = window.location.pathname;
  if (isBarePublicWebPath(pathname)) return;
  window.location.replace("/login?reason=expired");
}

async function fetchSession(): Promise<{
  authenticated: boolean;
  user: OrchUser | null;
  expiresAt: number | null;
}> {
  const sessionRes = await fetch("/api/auth/session", {
    credentials: "include",
    cache: "no-store",
  });
  if (!sessionRes.ok) {
    const refreshed = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (!refreshed.ok) {
      return { authenticated: false, user: null, expiresAt: null };
    }
    const retry = await fetch("/api/auth/session", {
      credentials: "include",
      cache: "no-store",
    });
    if (!retry.ok) return { authenticated: false, user: null, expiresAt: null };
    const body = (await retry.json()) as {
      authenticated?: boolean;
      user?: OrchUser | null;
      expiresAt?: number | null;
    };
    return {
      authenticated: Boolean(body.authenticated && body.user),
      user: body.user ?? null,
      expiresAt: body.expiresAt ?? null,
    };
  }
  const body = (await sessionRes.json()) as {
    authenticated?: boolean;
    user?: OrchUser | null;
    expiresAt?: number | null;
  };
  if (!body.authenticated || !body.user) {
    const rotated = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (!rotated.ok) {
      return { authenticated: false, user: null, expiresAt: null };
    }
    const retry = await fetch("/api/auth/session", {
      credentials: "include",
      cache: "no-store",
    });
    if (!retry.ok) return { authenticated: false, user: null, expiresAt: null };
    const next = (await retry.json()) as typeof body;
    return {
      authenticated: Boolean(next.authenticated && next.user),
      user: next.user ?? null,
      expiresAt: next.expiresAt ?? null,
    };
  }
  return {
    authenticated: true,
    user: body.user ?? null,
    expiresAt: body.expiresAt ?? null,
  };
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<OrchUser | null>(null);
  const [memberships, setMemberships] = useState<MembershipRow[]>([]);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);

  const loadMemberships = useCallback(async () => {
    const res = await orchFetch("/memberships");
    if (!res.ok) return [];
    return (await res.json()) as MembershipRow[];
  }, []);

  const hydrateFromSession = useCallback(async () => {
    const session = await fetchSession();
    if (!session.authenticated || !session.user) {
      setToken(null);
      setUser(null);
      setMemberships([]);
      setSessionExpiresAt(null);
      return false;
    }
    setToken(ORCH_SESSION_MARKER);
    setUser(session.user);
    setSessionExpiresAt(session.expiresAt);
    void loadMemberships().then(setMemberships).catch(() => undefined);
    return true;
  }, [loadMemberships]);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        await hydrateFromSession();
      } finally {
        if (!cancelled) setReady(true);
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [hydrateFromSession]);

  const login = useCallback(
    (nextUser: OrchUser) => {
      setToken(ORCH_SESSION_MARKER);
      setUser(nextUser);
      void loadMemberships().then(setMemberships);
    },
    [loadMemberships],
  );

  const applyAccessToken = useCallback(() => {
    void hydrateFromSession();
  }, [hydrateFromSession]);

  const logout = useCallback(() => {
    void orchLogout();
    setToken(null);
    setUser(null);
    setMemberships([]);
    setSessionExpiresAt(null);
  }, []);

  useEffect(() => {
    return subscribeOrchSession({
      onExpired: () => {
        setToken(null);
        setUser(null);
        setMemberships([]);
        setSessionExpiresAt(null);
        redirectToLoginIfAppShell();
      },
      onRefreshed: () => {
        void hydrateFromSession();
      },
    });
  }, [hydrateFromSession]);

  useEffect(() => {
    if (!token || sessionExpiresAt == null) return;
    const delay = Math.max(5_000, sessionExpiresAt - Date.now() - 90_000);
    const id = window.setTimeout(() => {
      void refreshOrchAccessToken().then((ok) => {
        if (ok === null) {
          void hydrateFromSession();
        }
      });
    }, delay);
    return () => window.clearTimeout(id);
  }, [token, sessionExpiresAt, hydrateFromSession]);

  const refreshMemberships = useCallback(async () => {
    if (!token) return;
    try {
      const next = await loadMemberships();
      setMemberships(next);
    } catch {
      /* keep prior list */
    }
  }, [token, loadMemberships]);

  const switchOrganization = useCallback(
    async (organizationId: string) => {
      if (!token) return;
      const res = await fetch("/api/auth/switch-organization", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });
      if (!res.ok) throw new Error("Switch organization failed");
      const data = (await res.json()) as {
        user?: OrchUser | null;
      };
      if (data.user) {
        login(data.user);
      } else {
        await hydrateFromSession();
      }
    },
    [token, login, hydrateFromSession],
  );

  const setHomeOrganization = useCallback(
    async (organizationId: string) => {
      if (!token) return;
      const res = await orchFetch("/auth/home-organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });
      if (!res.ok) throw new Error("Set home organization failed");
      const next = await loadMemberships();
      setMemberships(next);
    },
    [token, loadMemberships],
  );

  const permissions = user?.permissions ?? [];

  const can = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (user.isSuperAdmin || user.isOwner) return true;
      return permissions.includes(permission);
    },
    [user, permissions],
  );

  const value = useMemo(
    () => ({
      ready,
      token,
      user,
      memberships,
      permissions,
      can,
      login,
      logout,
      switchOrganization,
      setHomeOrganization,
      refreshMemberships,
      applyAccessToken,
    }),
    [
      ready,
      token,
      user,
      memberships,
      permissions,
      can,
      login,
      logout,
      switchOrganization,
      setHomeOrganization,
      refreshMemberships,
      applyAccessToken,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth requires AuthProvider");
  return ctx;
}