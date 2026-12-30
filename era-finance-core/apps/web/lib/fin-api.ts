/** Marker value when the httpOnly cookie session is active (not a JWT). */
export const FIN_SESSION_MARKER = "__fin_cookie_session__";

const CP_PREFIX = "/cp";

export type FinRefreshOutcome = "ok" | "failed" | "unavailable";

export type FinStaffSessionRecovery = "retry" | "unavailable" | "logout";

type FinSessionListener = {
  onExpired?: () => void;
  onRefreshed?: () => void;
};

const sessionListeners = new Set<FinSessionListener>();
let sessionExpiredLatch = false;
let refreshInFlight: Promise<FinRefreshOutcome> | null = null;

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

export function resetFinSessionExpiredLatchForTests(): void {
  sessionExpiredLatch = false;
}

export async function performRefresh(): Promise<FinRefreshOutcome> {
  if (typeof window === "undefined") return "failed";
  try {
    const res = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "include",
    });
    if (res.status === 503) {
      return "unavailable";
    }
    if (!res.ok) {
      notifyFinSessionExpired();
      return "failed";
    }
    const data = (await res.json()) as { authenticated?: boolean };
    if (!data.authenticated) {
      notifyFinSessionExpired();
      return "failed";
    }
    sessionExpiredLatch = false;
    for (const listener of sessionListeners) {
      listener.onRefreshed?.();
    }
    return "ok";
  } catch {
    return "failed";
  }
}

export type EnsureFinSessionOutcome = "ok" | FinRefreshOutcome;

/**
 * Returns `ok` when the BFF reports an authenticated session without refresh.
 * `unavailable` when revocation store / refresh path returns 503 — not a logout.
 */
export async function ensureFinSession(): Promise<EnsureFinSessionOutcome> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const sessionRes = await fetch("/api/auth/session", {
        credentials: "include",
        cache: "no-store",
      });
      if (sessionRes.status === 503) {
        return "unavailable";
      }
      if (sessionRes.ok) {
        const body = (await sessionRes.json()) as { authenticated?: boolean };
        if (body.authenticated) return "ok";
      }
      return performRefresh();
    } catch {
      return "failed";
    }
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

/** After a Finance API **401**, try BFF refresh once (not for CP `/cp` paths). */
export async function recoverFinanceStaffSessionAfter401(): Promise<FinStaffSessionRecovery> {
  const outcome = await ensureFinSession();
  if (outcome === "ok") return "retry";
  if (outcome === "unavailable") return "unavailable";
  return "logout";
}

export async function refreshFinAccessToken(): Promise<FinRefreshOutcome | "ok"> {
  return ensureFinSession();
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
  const outcome = await performRefresh();
  if (outcome === "unavailable") {
    return new Response(
      JSON.stringify({ error: "Session revocation store unavailable" }),
      { status: 503, headers: { "Content-Type": "application/json" } },
    );
  }
  if (outcome === "failed") {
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