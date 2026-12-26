/** @deprecated Tokens live in httpOnly cookies; use in-memory slot from `/api/auth/session`. */
export const ORCH_TOKEN_KEY = "era_orch_access_token";
/** @deprecated */
export const ORCH_REFRESH_KEY = "era_orch_refresh_token";

export const ORCH_API_URL =
  process.env.NEXT_PUBLIC_ORCH_API_URL ?? "http://127.0.0.1:4000";

const BFF_PREFIX = "/api/cp";

let memoryAccessToken: string | null = null;

export function getOrchAccessToken(): string | null {
  if (typeof window === "undefined") return memoryAccessToken;
  return memoryAccessToken;
}

export function getOrchRefreshToken(): string | null {
  return null;
}

export function setOrchTokens(accessToken: string, _refreshToken?: string | null): void {
  memoryAccessToken = accessToken;
  sessionExpiredLatch = false;
}

export function clearOrchTokens(): void {
  memoryAccessToken = null;
}

export function setMemoryOrchAccessToken(token: string | null): void {
  memoryAccessToken = token;
}

function decodeJwtJsonSegment(segment: string): Record<string, unknown> | null {
  try {
    const b64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function accessTokenExpiresAtMs(token: string): number | null {
  const payload = decodeJwtJsonSegment(token.split(".")[1] ?? "");
  return typeof payload?.exp === "number" ? payload.exp * 1000 : null;
}

export function tokenAlgorithm(token: string): string | null {
  const header = decodeJwtJsonSegment(token.split(".")[0] ?? "");
  return typeof header?.alg === "string" ? header.alg : null;
}

export function isAccessTokenUsable(token: string, skewMs = 120_000): boolean {
  const exp = accessTokenExpiresAtMs(token);
  if (exp == null) return true;
  return exp - Date.now() > skewMs;
}

type OrchSessionListener = {
  onExpired?: () => void;
  onRefreshed?: (accessToken: string) => void;
};

const sessionListeners = new Set<OrchSessionListener>();
let sessionExpiredLatch = false;
let refreshInFlight: Promise<string | null> | null = null;

export function subscribeOrchSession(listener: OrchSessionListener): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

export function notifyOrchSessionExpired(): void {
  if (sessionExpiredLatch) return;
  sessionExpiredLatch = true;
  clearOrchTokens();
  for (const listener of sessionListeners) {
    listener.onExpired?.();
  }
}

async function performRefresh(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (!res.ok) {
      notifyOrchSessionExpired();
      return null;
    }
    const data = (await res.json()) as { accessToken?: string };
    if (!data.accessToken) {
      notifyOrchSessionExpired();
      return null;
    }
    setOrchTokens(data.accessToken);
    for (const listener of sessionListeners) {
      listener.onRefreshed?.(data.accessToken);
    }
    return data.accessToken;
  } catch {
    return null;
  }
}

export async function refreshOrchAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = performRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

export async function ensureFreshOrchAccessToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const current = getOrchAccessToken();
  if (current && isAccessTokenUsable(current)) {
    return current;
  }
  const refreshed = await refreshOrchAccessToken();
  if (refreshed) return refreshed;
  if (current && isAccessTokenUsable(current, 0)) return current;
  return null;
}

export type OrchFetchInit = RequestInit & {
  token?: string | null;
  /** Skip 401 → refresh → retry (refresh endpoint itself). */
  skipAuthRetry?: boolean;
  /** Call orchestrator API directly with Bearer (rare; default is same-origin BFF). */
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

  const bearer = token ?? memoryAccessToken;
  const first = await send(direct ? bearer : null);
  if (skipAuthRetry || direct || first.status !== 401) {
    return first;
  }

  const fresh = await refreshOrchAccessToken();
  if (!fresh) {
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
  clearOrchTokens();
}