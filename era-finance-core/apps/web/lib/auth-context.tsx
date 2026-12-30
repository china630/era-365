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
  ACCESS_FLAGS_KEY,
  ORGS_KEY,
  USER_KEY,
} from "./session-keys";
import {
  FIN_SESSION_MARKER,
  finLogout,
  refreshFinAccessToken,
  subscribeFinSession,
} from "./fin-api";
import { apiFetch } from "./api-client";
import { FALLBACK_CURRENCY_CODES } from "./currencies";
import { isPublicWebPath } from "./public-routes";
import { dispatchOpsOrganizationChanged } from "@era/satellite-kit/ui";

export type OrgSummary = {
  id: string;
  name: string;
  taxId: string;
  currency: string;
  role: string;
  kind: "COMMERCIAL" | "BUDGET" | "NGO";
};

export type AuthUser = {
  id: string;
  email: string;
  role: string | null;
  organizationId: string | null;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  phone?: string | null;
  locale?: "AZ" | "RU";
  isSuperAdmin?: boolean;
  isOwner?: boolean;
};

export type SessionAccessFlags = {
  canPostAccounting: boolean;
  canViewHoldingReports: boolean;
  permissions?: string[];
};

const DEFAULT_ACCESS_FLAGS: SessionAccessFlags = {
  canPostAccounting: false,
  canViewHoldingReports: false,
  permissions: [],
};

type SessionUserPayload = {
  id: string;
  email: string;
  organizationId: string | null;
  role: string | null;
  isSuperAdmin?: boolean;
  isOwner?: boolean;
};

type AuthContextValue = {
  ready: boolean;
  /** `FIN_SESSION_MARKER` when httpOnly session is active — not a JWT. */
  token: string | null;
  user: AuthUser | null;
  organizations: OrgSummary[];
  organizationId: string | null;
  currencyCodes: readonly string[];
  access: SessionAccessFlags;
  login: (user: AuthUser, organizations: OrgSummary[], access?: SessionAccessFlags) => void;
  logout: () => Promise<void>;
  switchOrganization: (organizationId: string) => Promise<void>;
  refreshSession: () => Promise<void>;
  impersonateAsUser: (targetUserId: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function redirectToLoginIfAppShell(): void {
  if (typeof window === "undefined") return;
  const pathname = window.location.pathname;
  if (isPublicWebPath(pathname)) return;
  window.location.replace("/login?reason=expired");
}

function mergeSessionUser(base: SessionUserPayload, full?: AuthUser | null): AuthUser {
  if (full) return full;
  return {
    id: base.id,
    email: base.email,
    role: base.role,
    organizationId: base.organizationId,
    firstName: null,
    lastName: null,
    fullName: null,
    avatarUrl: null,
    isSuperAdmin: base.isSuperAdmin,
    isOwner: base.isOwner,
  };
}

async function fetchSession(): Promise<{
  authenticated: boolean;
  user: SessionUserPayload | null;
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
      user?: SessionUserPayload | null;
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
    user?: SessionUserPayload | null;
    expiresAt?: number | null;
  };
  if (!body.authenticated || !body.user) {
    const rotated = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (!rotated.ok) {
      if (rotated.status === 503 && body.user) {
        return {
          authenticated: Boolean(body.authenticated && body.user),
          user: body.user ?? null,
          expiresAt: body.expiresAt ?? null,
        };
      }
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

async function fetchCurrencyCodesFromApi(): Promise<string[]> {
  try {
    const res = await apiFetch("/api/system/currencies");
    if (!res.ok) {
      return [...FALLBACK_CURRENCY_CODES];
    }
    const rows = (await res.json()) as { code?: string }[];
    const codes = rows
      .map((r) => String(r.code ?? "").trim().toUpperCase())
      .filter((c) => /^[A-Z]{3}$/.test(c));
    return codes.length > 0 ? codes : [...FALLBACK_CURRENCY_CODES];
  } catch {
    return [...FALLBACK_CURRENCY_CODES];
  }
}

async function fetchMeProfile(): Promise<{
  user: AuthUser;
  organizations: OrgSummary[];
  access: SessionAccessFlags;
} | null> {
  const res = await apiFetch("/api/auth/me");
  if (!res.ok) return null;
  const data = (await res.json()) as {
    user: AuthUser;
    organizations: OrgSummary[];
    access?: SessionAccessFlags;
  };
  return {
    user: data.user,
    organizations: data.organizations ?? [],
    access: data.access ?? DEFAULT_ACCESS_FLAGS,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [organizations, setOrganizations] = useState<OrgSummary[]>([]);
  const [access, setAccess] = useState<SessionAccessFlags>(DEFAULT_ACCESS_FLAGS);
  const [currencyCodes, setCurrencyCodes] = useState<string[]>(() => [
    ...FALLBACK_CURRENCY_CODES,
  ]);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<number | null>(null);

  const applyProfileCache = useCallback(
    (profile: {
      user: AuthUser;
      organizations: OrgSummary[];
      access: SessionAccessFlags;
    }) => {
      sessionStorage.setItem(USER_KEY, JSON.stringify(profile.user));
      sessionStorage.setItem(ORGS_KEY, JSON.stringify(profile.organizations));
      sessionStorage.setItem(ACCESS_FLAGS_KEY, JSON.stringify(profile.access));
      setUser(profile.user);
      setOrganizations(profile.organizations);
      setAccess(profile.access);
      void fetchCurrencyCodesFromApi().then(setCurrencyCodes);
    },
    [],
  );

  const hydrateFromSession = useCallback(async () => {
    const session = await fetchSession();
    if (!session.authenticated || !session.user) {
      setToken(null);
      setUser(null);
      setOrganizations([]);
      setAccess(DEFAULT_ACCESS_FLAGS);
      setSessionExpiresAt(null);
      return false;
    }
    setToken(FIN_SESSION_MARKER);
    setSessionExpiresAt(session.expiresAt);
    if (typeof window !== "undefined" && !isPublicWebPath(window.location.pathname)) {
      const profile = await fetchMeProfile();
      if (profile) {
        applyProfileCache(profile);
      } else {
        setUser(mergeSessionUser(session.user));
      }
    } else {
      try {
        const u = sessionStorage.getItem(USER_KEY);
        if (u) setUser(JSON.parse(u) as AuthUser);
        else setUser(mergeSessionUser(session.user));
      } catch {
        setUser(mergeSessionUser(session.user));
      }
    }
    return true;
  }, [applyProfileCache]);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        if (typeof window !== "undefined") {
          try {
            const o = sessionStorage.getItem(ORGS_KEY);
            if (o) setOrganizations(JSON.parse(o) as OrgSummary[]);
            const a = sessionStorage.getItem(ACCESS_FLAGS_KEY);
            if (a) setAccess({ ...DEFAULT_ACCESS_FLAGS, ...JSON.parse(a) });
          } catch {
            /* ignore stale cache */
          }
        }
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
    (nextUser: AuthUser, orgs: OrgSummary[], flags?: SessionAccessFlags) => {
      const nextFlags = flags ?? DEFAULT_ACCESS_FLAGS;
      sessionStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      sessionStorage.setItem(ORGS_KEY, JSON.stringify(orgs));
      sessionStorage.setItem(ACCESS_FLAGS_KEY, JSON.stringify(nextFlags));
      setToken(FIN_SESSION_MARKER);
      setUser(nextUser);
      setOrganizations(orgs);
      setAccess(nextFlags);
      void fetchCurrencyCodesFromApi().then(setCurrencyCodes);
    },
    [],
  );

  const logout = useCallback(async () => {
    await finLogout();
    sessionStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(ORGS_KEY);
    sessionStorage.removeItem(ACCESS_FLAGS_KEY);
    setToken(null);
    setUser(null);
    setOrganizations([]);
    setAccess(DEFAULT_ACCESS_FLAGS);
    setCurrencyCodes([...FALLBACK_CURRENCY_CODES]);
    setSessionExpiresAt(null);
    try {
      window.location.replace("/login");
    } catch {
      /* ignore */
    }
  }, []);

  const switchOrganization = useCallback(
    async (organizationId: string) => {
      const res = await fetch("/api/auth/switch-organization", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });
      if (!res.ok) {
        throw new Error(`switch failed: ${res.status}`);
      }
      const data = (await res.json()) as {
        user?: SessionUserPayload | AuthUser | null;
        organizations?: OrgSummary[];
        access?: SessionAccessFlags;
      };
      setToken(FIN_SESSION_MARKER);
      if (data.user) {
        const profile = await fetchMeProfile();
        if (profile) {
          applyProfileCache(profile);
        } else {
          login(
            mergeSessionUser(data.user as SessionUserPayload),
            data.organizations ?? [],
            data.access,
          );
        }
      } else {
        await hydrateFromSession();
      }
      dispatchOpsOrganizationChanged();
    },
    [applyProfileCache, hydrateFromSession, login],
  );

  const refreshSession = useCallback(async () => {
    const profile = await fetchMeProfile();
    if (!profile) return;
    applyProfileCache(profile);
  }, [applyProfileCache]);

  const impersonateAsUser = useCallback(
    async (targetUserId: string) => {
      const res = await apiFetch(`/api/admin/impersonate/${targetUserId}`, {
        method: "POST",
      });
      if (!res.ok) {
        throw new Error(`impersonate failed: ${res.status}`);
      }
      const data = (await res.json()) as {
        user?: AuthUser;
        organizations?: OrgSummary[];
        access?: SessionAccessFlags;
      };
      if (data.user) {
        login(data.user, data.organizations ?? [], data.access);
        return;
      }
      await hydrateFromSession();
    },
    [hydrateFromSession, login],
  );

  useEffect(() => {
    return subscribeFinSession({
      onExpired: () => {
        setToken(null);
        setUser(null);
        setOrganizations([]);
        setAccess(DEFAULT_ACCESS_FLAGS);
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
      void refreshFinAccessToken().then(() => {
        void hydrateFromSession();
      });
    }, delay);
    return () => window.clearTimeout(id);
  }, [token, sessionExpiresAt, hydrateFromSession]);

  useEffect(() => {
    if (!ready || !token) return;
    if (typeof window !== "undefined" && isPublicWebPath(window.location.pathname)) {
      return;
    }
    let cancelled = false;
    void (async () => {
      const profile = await fetchMeProfile();
      if (cancelled || !profile) return;
      applyProfileCache(profile);
    })();
    return () => {
      cancelled = true;
    };
  }, [ready, token, applyProfileCache]);

  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      token,
      user,
      organizations,
      organizationId: user?.organizationId ?? null,
      currencyCodes,
      access,
      login,
      logout,
      switchOrganization,
      refreshSession,
      impersonateAsUser,
    }),
    [
      ready,
      token,
      user,
      organizations,
      currencyCodes,
      access,
      login,
      logout,
      switchOrganization,
      refreshSession,
      impersonateAsUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}