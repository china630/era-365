import { USER_KEY, ORGS_KEY } from "./session-keys";
import { isPublicWebPath } from "./public-routes";
import { parseApiErrorPayload } from "./api-error-text";
import { recoverFinanceStaffSessionAfter401 } from "./fin-api";

/**
 * В браузере — относительный origin (`/api/...`), чтобы запросы шли через Next rewrites на бэкенд.
 * На сервере (RSC и т.п.) — прямой URL API.
 */
export function apiBaseUrl(): string {
  if (typeof window !== "undefined") {
    return "";
  }
  return process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:4100";
}

/** Control plane (era-orchestrator) — billing, subscription, referrals, early-access. */
export function controlPlaneBaseUrl(): string {
  if (typeof window !== "undefined") {
    return "";
  }
  return (
    process.env.NEXT_PUBLIC_CONTROL_PLANE_URL ??
    process.env.CONTROL_PLANE_URL ??
    "http://127.0.0.1:4000"
  ).replace(/\/$/, "");
}

const CP_API_PREFIXES = [
  "/api/subscription",
  "/api/billing",
  "/api/partner",
  "/api/early-access",
  "/api/public/pricing",
  "/api/admin/config/billing",
  "/api/admin/pricing-bundles",
  "/api/admin/pricing-modules",
  "/api/admin/referrals",
  "/api/admin/early-access",
  "/api/platform/notifications",
  "/api/admin/platform/notifications",
] as const;

function isControlPlaneApiPath(pathname: string): boolean {
  if (
    CP_API_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
    return true;
  }
  return /^\/api\/admin\/organizations\/[^/]+\/subscription$/.test(pathname);
}

/** Maps Finance `/api/...` routes to browser `/cp/...` BFF (same-origin, httpOnly CP cookies). */
export function resolveApiUrl(path: string): string {
  if (path.startsWith("http")) return path;
  const qIndex = path.indexOf("?");
  const pathname = qIndex >= 0 ? path.slice(0, qIndex) : path;
  const search = qIndex >= 0 ? path.slice(qIndex) : "";
  if (!isControlPlaneApiPath(pathname)) {
    return `${apiBaseUrl()}${path}`;
  }
  let cpPath: string;
  if (pathname.startsWith("/api/platform/")) {
    cpPath = pathname.replace(/^\/api\//, "/");
  } else {
    cpPath = pathname.replace(/^\/api\//, "/v1/");
  }
  if (typeof window !== "undefined") {
    return `/cp${cpPath}${search}`;
  }
  return `${controlPlaneBaseUrl()}${cpPath}${search}`;
}

function parsePathname(path: string): string {
  try {
    if (path.startsWith("http")) {
      return new URL(path).pathname;
    }
    return (path.split("?")[0] ?? path).trim();
  } catch {
    return path;
  }
}

function clearFinanceSessionAndRedirectToLogin(): void {
  sessionStorage.removeItem(USER_KEY);
  sessionStorage.removeItem(ORGS_KEY);
  const currentPath = window.location.pathname;
  if (!isPublicWebPath(currentPath)) {
    window.location.replace("/login");
  }
}

function roleDeniedToast(): string {
  const match = document.cookie.match(/(?:^|; )era_i18n_lang=([^;]+)/);
  const value = match?.[1] ? decodeURIComponent(match[1]) : "";
  if (value === "ru") return "У вашей роли нет этого действия.";
  if (value === "az") return "Bu əməliyyata icazəniz yoxdur.";
  return "Your role does not include this action.";
}

async function emitApiErrorToast(res: Response): Promise<void> {
  try {
    const text = await res.clone().text();
    const parsed = parseApiErrorPayload(text);
    const roleDenied =
      parsed.code === "FORBIDDEN" ||
      parsed.message.trim() === "Forbidden: insufficient permissions";
    const message = roleDenied
      ? roleDeniedToast()
      : parsed.message || `HTTP ${res.status}`;
    window.dispatchEvent(
      new CustomEvent("erafinance:api-error", {
        detail: { status: res.status, message, code: parsed.code },
      }),
    );
  } catch {
    window.dispatchEvent(
      new CustomEvent("erafinance:api-error", {
        detail: { status: res.status, message: `HTTP ${res.status}` },
      }),
    );
  }
}

/** Same event as {@link emitApiErrorToast} for failures without a `Response` (e.g. network). */
export function emitClientApiError(status: number, message: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("erafinance:api-error", {
      detail: { status, message },
    }),
  );
}

export function apiFetch(
  path: string,
  init: RequestInit = {},
  opts?: { skipErrorToast?: boolean },
): Promise<Response> {
  const headers = new Headers(init.headers);
  const pathname = parsePathname(path);
  const isCp = isControlPlaneApiPath(pathname);
  const url = resolveApiUrl(path);

  const run = (requestInit: RequestInit): Promise<Response> =>
    fetch(url, {
      ...requestInit,
      credentials: "include",
    });

  const attempt = async (requestInit: RequestInit): Promise<Response> => {
    const res = await run(requestInit);
    const method = (requestInit.method ?? init.method ?? "GET").toUpperCase();
    const normalizedPath = pathname.replace(/\/+$/, "") || pathname;
    const isAuthLoginPost =
      method === "POST" &&
      (normalizedPath === "/api/auth/login" ||
        normalizedPath.endsWith("/api/auth/login"));
    const isCpProvisionPost =
      method === "POST" &&
      (normalizedPath === "/api/auth/cp-provision" ||
        normalizedPath.endsWith("/api/auth/cp-provision"));
    const isAuthRefreshPost =
      method === "POST" &&
      (normalizedPath === "/api/auth/refresh" ||
        normalizedPath.endsWith("/api/auth/refresh"));
    const isAuthSessionGet =
      method === "GET" &&
      (normalizedPath === "/api/auth/session" ||
        normalizedPath.endsWith("/api/auth/session"));

    if (res.status === 401 && typeof window !== "undefined") {
      if (isAuthLoginPost || isCpProvisionPost) {
        sessionStorage.removeItem(USER_KEY);
        sessionStorage.removeItem(ORGS_KEY);
      } else if (!isCp && !isAuthRefreshPost && !isAuthSessionGet) {
        const recovery = await recoverFinanceStaffSessionAfter401();
        if (recovery === "retry") {
          return attempt(requestInit);
        }
        if (recovery === "unavailable") {
          return new Response(
            JSON.stringify({ error: "Session store temporarily unavailable" }),
            { status: 503, headers: { "Content-Type": "application/json" } },
          );
        }
        clearFinanceSessionAndRedirectToLogin();
      }
    }
    let skipApiErrorToast = false;
    if (res.status === 403 && typeof window !== "undefined") {
      const clone = res.clone();
      try {
        const data: unknown = await clone.json();
        if (
          data &&
          typeof data === "object" &&
          "code" in data &&
          (data as { code?: string }).code === "SUBSCRIPTION_READ_ONLY"
        ) {
          skipApiErrorToast = true;
          window.dispatchEvent(
            new CustomEvent("erafinance:subscription-read-only", {
              detail: data,
            }),
          );
        }
        if (
          data &&
          typeof data === "object" &&
          "code" in data &&
          (data as { code?: string }).code === "MODULE_NOT_ENTITLED"
        ) {
          skipApiErrorToast = true;
        }
      } catch {
        /* ignore */
      }
    }
    if (res.status === 402 && typeof window !== "undefined") {
      const clone = res.clone();
      try {
        const data: unknown = await clone.json();
        const code =
          data && typeof data === "object" && "code" in data
            ? (data as { code?: string }).code
            : undefined;
        if (
          code === "QUOTA_EXCEEDED" ||
          code === "CREDIT_HARD_LOCK" ||
          code === "USAGE_CAP_EXCEEDED"
        ) {
          skipApiErrorToast = true;
          window.dispatchEvent(
            new CustomEvent("erafinance:quota-upgrade", { detail: data }),
          );
        }
      } catch {
        /* ignore */
      }
    }
    const isRead = method === "GET" || method === "HEAD";
    if (
      typeof window !== "undefined" &&
      res.status >= 400 &&
      !opts?.skipErrorToast &&
      !skipApiErrorToast &&
      !isRead &&
      (res.status !== 401 || isAuthLoginPost)
    ) {
      void emitApiErrorToast(res);
    }
    return res;
  };

  return attempt({ ...init, headers });
}

/**
 * POST with `keepalive` for `pagehide` / unmount (cookie session only).
 */
export function apiPostKeepalive(path: string, body: unknown): void {
  if (typeof window === "undefined") return;
  const headers = new Headers({ "Content-Type": "application/json" });
  const url = resolveApiUrl(path);
  void fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    keepalive: true,
    credentials: "include",
  });
}