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
  accessTokenExpiresAtMs,
  clearOrchTokens,
  getOrchAccessToken,
  isAccessTokenUsable,
  notifyOrchSessionExpired,
  orchFetch,
  orchLogout,
  refreshOrchAccessToken,
  setOrchTokens,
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

type JwtClaims = {
  sub?: string;
  email?: string;
  organizationId?: string | null;
  role?: string | null;
  isSuperAdmin?: boolean;
  isOwner?: boolean;
  permissions?: string[];
};

function userFromToken(accessToken: string): OrchUser {
  const payload = JSON.parse(atob(accessToken.split(".")[1] ?? "")) as JwtClaims;
  return {
    id: payload.sub ?? "",
    email: payload.email ?? "",
    organizationId: payload.organizationId ?? null,
    role: payload.role ?? null,
    isSuperAdmin: payload.isSuperAdmin ?? false,
    isOwner: payload.isOwner ?? false,
    permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
  };
}

type AuthContextValue = {
  ready: boolean;
  token: string | null;
  user: OrchUser | null;
  memberships: MembershipRow[];
  permissions: string[];
  can: (permission: string) => boolean;
  login: (
    accessToken: string,
    user: OrchUser,
    refreshToken?: string | null,
  ) => void;
  logout: () => void;
  switchOrganization: (organizationId: string) => Promise<void>;
  setHomeOrganization: (organizationId: string) => Promise<void>;
  /** Reload org switcher rows (e.g. after owner creates a department). */
  refreshMemberships: () => Promise<void>;
  applyAccessToken: (accessToken: string, refreshToken?: string | null) => void;
};

function redirectToLoginIfAppShell(): void {
  if (typeof window === "undefined") return;
  const pathname = window.location.pathname;
  if (isBarePublicWebPath(pathname)) return;
  window.location.replace("/login?reason=expired");
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<OrchUser | null>(null);
  const [memberships, setMemberships] = useState<MembershipRow[]>([]);

  const loadMemberships = useCallback(async (accessToken: string) => {
    const res = await orchFetch("/memberships", { token: accessToken });
    if (!res.ok) return [];
    return (await res.json()) as MembershipRow[];
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const sessionRes = await fetch("/api/auth/session", {
          credentials: "include",
          cache: "no-store",
        });
        if (cancelled) return;
        if (!sessionRes.ok) {
          setReady(true);
          return;
        }
        const session = (await sessionRes.json()) as {
          accessToken?: string | null;
          user?: OrchUser | null;
        };
        let access = session.accessToken ?? null;
        if (access && !isAccessTokenUsable(access, 30_000)) {
          access = await refreshOrchAccessToken();
        }
        if (cancelled) return;
        if (!access) {
          setReady(true);
          return;
        }
        setOrchTokens(access);
        setToken(access);
        setUser(session.user ?? userFromToken(access));
        setReady(true);
        void loadMemberships(access).then(setMemberships).catch(() => undefined);
      } catch {
        if (!cancelled) setReady(true);
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, [loadMemberships]);

  const login = useCallback(
    (
      accessToken: string,
      nextUser: OrchUser,
      refreshToken?: string | null,
    ) => {
      setOrchTokens(accessToken, refreshToken);
      setToken(accessToken);
      const fromJwt = userFromToken(accessToken);
      setUser({
        ...nextUser,
        isOwner: fromJwt.isOwner ?? nextUser.isOwner,
        permissions: fromJwt.permissions ?? nextUser.permissions ?? [],
      });
      void loadMemberships(accessToken).then(setMemberships);
    },
    [loadMemberships],
  );

  const applyAccessToken = useCallback(
    (accessToken: string, refreshToken?: string | null) => {
      setOrchTokens(accessToken, refreshToken);
      setToken(accessToken);
      setUser(userFromToken(accessToken));
    },
    [],
  );

  const logout = useCallback(() => {
    void orchLogout();
    clearOrchTokens();
    setToken(null);
    setUser(null);
    setMemberships([]);
  }, []);

  useEffect(() => {
    return subscribeOrchSession({
      onExpired: () => {
        setToken(null);
        setUser(null);
        setMemberships([]);
        redirectToLoginIfAppShell();
      },
      onRefreshed: (accessToken) => {
        setToken(accessToken);
        try {
          setUser(userFromToken(accessToken));
        } catch {
          /* keep previous user until next call */
        }
      },
    });
  }, []);

  useEffect(() => {
    if (!token) return;
    const exp = accessTokenExpiresAtMs(token);
    if (exp == null) return;
    const delay = Math.max(5_000, exp - Date.now() - 90_000);
    const id = window.setTimeout(() => {
      void refreshOrchAccessToken().then((fresh) => {
        if (fresh) return;
        const current = getOrchAccessToken();
        if (current && isAccessTokenUsable(current, 0)) return;
        notifyOrchSessionExpired();
      });
    }, delay);
    return () => window.clearTimeout(id);
  }, [token]);

  const refreshMemberships = useCallback(async () => {
    const access = getOrchAccessToken() ?? token;
    if (!access) return;
    try {
      const next = await loadMemberships(access);
      setMemberships(next);
    } catch {
      /* keep prior list */
    }
  }, [token, loadMemberships]);

  const switchOrganization = useCallback(
    async (organizationId: string) => {
      const access = getOrchAccessToken() ?? token;
      if (!access) return;
      const res = await fetch("/api/auth/switch-organization", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });
      if (!res.ok) throw new Error("Switch organization failed");
      const data = (await res.json()) as {
        accessToken: string;
        refreshToken?: string;
        claims: {
          sub: string;
          email: string;
          organizationId: string;
          role: string;
          isSuperAdmin?: boolean;
          isOwner?: boolean;
          permissions?: string[];
        };
      };
      const nextUser: OrchUser = {
        id: data.claims.sub,
        email: data.claims.email,
        organizationId: data.claims.organizationId,
        role: data.claims.role,
        isSuperAdmin: data.claims.isSuperAdmin,
        isOwner: data.claims.isOwner,
        permissions: data.claims.permissions ?? [],
      };
      // login() reloads memberships (picker / DEPT grouping).
      login(data.accessToken, nextUser, data.refreshToken);
    },
    [token, login],
  );

  const setHomeOrganization = useCallback(
    async (organizationId: string) => {
      const access = getOrchAccessToken() ?? token;
      if (!access) return;
      const res = await orchFetch("/auth/home-organization", {
        method: "POST",
        token: access,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });
      if (!res.ok) throw new Error("Set home organization failed");
      const next = await loadMemberships(getOrchAccessToken() ?? access);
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
