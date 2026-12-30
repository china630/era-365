import { USER_KEY } from "./session-keys";

export type SessionUserPayload = {
  id: string;
  email: string;
  role: string | null;
  organizationId: string | null;
  isSuperAdmin?: boolean;
  isOwner?: boolean;
};

export type FinanceBffSessionResult = {
  authenticated: boolean;
  user: SessionUserPayload | null;
  expiresAt: number | null;
  /** Session/refresh BFF returned 503 — caller must not clear client session or redirect to login. */
  sessionStoreUnavailable?: boolean;
};

export function readCachedFinanceSessionUser(): SessionUserPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(USER_KEY);
    if (!raw) return null;
    const user = JSON.parse(raw) as SessionUserPayload;
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

function unavailableResult(
  cachedUser: SessionUserPayload | null,
): FinanceBffSessionResult {
  if (cachedUser) {
    return {
      authenticated: true,
      user: cachedUser,
      expiresAt: null,
      sessionStoreUnavailable: true,
    };
  }
  return {
    authenticated: false,
    user: null,
    expiresAt: null,
    sessionStoreUnavailable: true,
  };
}

type SessionJson = {
  authenticated?: boolean;
  user?: SessionUserPayload | null;
  expiresAt?: number | null;
};

/**
 * Load Finance staff session via BFF. Treats revocation-store **503** as transient:
 * does not report logged-out unless refresh/session failed for other reasons.
 */
export async function fetchFinanceBffSession(
  fetchFn: typeof fetch = fetch,
  readCachedUser: () => SessionUserPayload | null = readCachedFinanceSessionUser,
): Promise<FinanceBffSessionResult> {
  const cached = readCachedUser();

  const sessionRes = await fetchFn("/api/auth/session", {
    credentials: "include",
    cache: "no-store",
  });
  if (sessionRes.status === 503) {
    return unavailableResult(cached);
  }
  if (!sessionRes.ok) {
    const refreshed = await fetchFn("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (refreshed.status === 503) {
      return unavailableResult(cached);
    }
    if (!refreshed.ok) {
      return { authenticated: false, user: null, expiresAt: null };
    }
    const retry = await fetchFn("/api/auth/session", {
      credentials: "include",
      cache: "no-store",
    });
    if (retry.status === 503) {
      return unavailableResult(cached);
    }
    if (!retry.ok) {
      return { authenticated: false, user: null, expiresAt: null };
    }
    const body = (await retry.json()) as SessionJson;
    return {
      authenticated: Boolean(body.authenticated && body.user),
      user: body.user ?? null,
      expiresAt: body.expiresAt ?? null,
    };
  }
  const body = (await sessionRes.json()) as SessionJson;
  if (!body.authenticated || !body.user) {
    const rotated = await fetchFn("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (rotated.status === 503) {
      return unavailableResult(body.user ?? cached);
    }
    if (!rotated.ok) {
      return { authenticated: false, user: null, expiresAt: null };
    }
    const retry = await fetchFn("/api/auth/session", {
      credentials: "include",
      cache: "no-store",
    });
    if (retry.status === 503) {
      return unavailableResult(body.user ?? cached);
    }
    if (!retry.ok) {
      return { authenticated: false, user: null, expiresAt: null };
    }
    const next = (await retry.json()) as SessionJson;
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