/** Marker value when the httpOnly cookie session is active (not a JWT). */
export const ORCH_SESSION_MARKER = "__orch_cookie_session__";

/** @deprecated No longer stored in localStorage. */
export const ORCH_TOKEN_KEY = "era_orch_access_token";
/** @deprecated */
export const ORCH_REFRESH_KEY = "era_orch_refresh_token";

export const ORCH_API_URL =
  process.env.NEXT_PUBLIC_ORCH_API_URL ?? "http://127.0.0.1:4000";

const BFF_PREFIX = "/api/cp";

type OrchSessionListener = {
  onExpired?: () => void;
  onRefreshed?: () => void;
};

const sessionListeners = new Set<OrchSessionListener>();
let sessionExpiredLatch = false;
let refreshInFlight: Promise<boolean> | null = null;

export function getOrchAccessToken(): null {
  return null;
}

export function getOrchRefreshToken(): null {
  return null;
}

export function setOrchTokens(_accessToken?: string, _refreshToken?: string | null): void {
  sessionExpiredLatch = false;
}

export function clearOrchTokens(): void {
  sessionExpiredLatch = false;
}

export function setMemoryOrchAccessToken(_token: string | null): void {
  /* no-op: tokens are httpOnly only */
}

export function accessTokenExpiresAtMs(_token: string): number | null {
  return null;
}

export function tokenAlgorithm(_token: string): string | null {
  return null;
}

export function isAccessTokenUsable(_token: string, _skewMs = 120_000): boolean {
  return false;
}

export function subscribeOrchSession(listener: OrchSessionListener): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

export function notifyOrchSessionExpired(): void {
  if (sessionExpiredLatch) return;
  sessionExpiredLatch = true;
  for (const listener of sessionListeners) {
    listener.onExpired?.();
  }
}

async function performRefresh(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const res = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) {
      notifyOrchSessionExpired();
      return false;
    }
    const data = (await res.json()) as { authenticated?: boolean };
    if (!data.authenticated) {
      notifyOrchSessionExpired();
      return false;
    }
    sessionExpiredLatch = false;
    for (const listener of sessionListeners) {
      listener.onRefreshed?.();
    }
    return true;
  } catch {
    return false;
  }
}

export async function refreshOrchAccessToken(): Promise<null> {
  await ensureOrchSession();
  return null;
}

/** Ensures a valid httpOnly session (refreshing when needed). */
export async function ensureOrchSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const sessionRes = await fetch("/api/auth/session", {
        credentials: "include",
        cache: "no-store",
      });
      if (sessionRes.ok) {
        const body = (await sessionRes.json()) as { authenticated?: boolean };
        if (body.authenticated) return true;
      }
      return performRefresh();
    } catch {
      return false;
    }
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/** @deprecated Use `ensureOrchSession()` — JWTs are not exposed to browser JS. */
export async function ensureFreshOrchAccessToken(): Promise<null> {
  await ensureOrchSession();
  return null;
}

export type OrchFetchInit = RequestInit & {
  /** Ignored for same-origin BFF (cookie session). Used only with `direct: true`. */
  token?: string | null;
  skipAuthRetry?: boolean;
  /** Call orchestrator API directly (agency/buyer contours only). */
  direct?: boolean;
};

export async function orchFetch(
  path: string,
  init: OrchFetchInit = {},
): Promise<Response> {
  const { token, skipAuthRetry, direct, ...rest } = init;

  const send = async (bearer?: string | null) => {
    const headers = new Headers(rest.headers);
    if (!headers.has("Content-Type") && rest.body) {
      headers.set("Content-Type", "application/json");
    }
    const url = direct
      ? `${ORCH_API_URL.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`
      : `${BFF_PREFIX}${path.startsWith("/") ? path : `/${path}`}`;
    if (direct && bearer) {
      headers.set("Authorization", `Bearer ${bearer}`);
    }
    return fetch(url, {
      ...rest,
      headers,
      credentials: direct ? rest.credentials : "include",
    });
  };

  const first = await send(direct ? token : null);
  if (skipAuthRetry || direct || first.status !== 401) {
    return first;
  }

  const refreshed = await performRefresh();
  if (!refreshed) {
    notifyOrchSessionExpired();
    return first;
  }
  const retry = await send(null);
  if (retry.status === 401) {
    notifyOrchSessionExpired();
  }
  return retry;
}

export async function orchLogout(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
}