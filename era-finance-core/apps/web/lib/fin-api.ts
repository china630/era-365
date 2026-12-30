/** Marker value when the httpOnly cookie session is active (not a JWT). */
export const FIN_SESSION_MARKER = "__fin_cookie_session__";

const CP_PREFIX = "/cp";

type FinSessionListener = {
  onExpired?: () => void;
  onRefreshed?: () => void;
};

const sessionListeners = new Set<FinSessionListener>();
let sessionExpiredLatch = false;
let refreshInFlight: Promise<boolean> | null = null;

export function subscribeFinSession(listener: FinSessionListener): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

export function notifyFinSessionExpired(): void {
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
    if (res.status === 503) {
      return true;
    }
    if (!res.ok) {
      notifyFinSessionExpired();
      return false;
    }
    const data = (await res.json()) as { authenticated?: boolean };
    if (!data.authenticated) {
      notifyFinSessionExpired();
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

export async function ensureFinSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const sessionRes = await fetch("/api/auth/session", {
        credentials: "include",
        cache: "no-store",
      });
      if (sessionRes.status === 503) {
        return true;
      }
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

export async function refreshFinAccessToken(): Promise<null> {
  await ensureFinSession();
  return null;
}

export type FinFetchInit = RequestInit & {
  skipAuthRetry?: boolean;
};

/**
 * Browser fetch to control-plane paths via hardened `/cp` BFF (cookie session only).
 */
export async function finFetch(
  path: string,
  init: FinFetchInit = {},
): Promise<Response> {
  const { skipAuthRetry, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (!headers.has("Content-Type") && rest.body) {
    headers.set("Content-Type", "application/json");
  }
  const url = `${CP_PREFIX}${path.startsWith("/") ? path : `/${path}`}`;
  const send = () =>
    fetch(url, {
      ...rest,
      headers,
      credentials: "include",
    });

  const first = await send();
  if (skipAuthRetry || first.status !== 401) {
    return first;
  }
  const refreshed = await performRefresh();
  if (!refreshed) {
    notifyFinSessionExpired();
    return first;
  }
  const retry = await send();
  if (retry.status === 401) {
    notifyFinSessionExpired();
  }
  return retry;
}

export async function finLogout(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
}