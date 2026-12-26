import { financeWebUrl } from "@era/satellite-kit/platform/industry-modules";
import type { SatelliteSsoTicket } from "@era/satellite-kit/auth/sso-launch";
import { ensureOrchSession, orchFetch } from "./orch-api";

/**
 * Fetch a server-signed satellite SSO ticket via the httpOnly BFF session.
 */
export async function fetchSatelliteSsoTicket(
  organizationId: string,
): Promise<SatelliteSsoTicket | null> {
  if (!(await ensureOrchSession())) return null;
  try {
    const res = await orchFetch("/auth/satellite-sso-ticket", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId }),
    });
    if (!res.ok) return null;
    return (await res.json()) as SatelliteSsoTicket;
  } catch {
    return null;
  }
}

export async function fetchSatelliteLaunchUrl(
  satelliteKey: string,
): Promise<{ baseUrl: string; source: "registry" | "env" | "system_config" } | null> {
  if (!(await ensureOrchSession())) return null;
  try {
    const q = encodeURIComponent(satelliteKey);
    const res = await orchFetch(`/v1/satellites/launch-url?satelliteKey=${q}`, {
      method: "GET",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      baseUrl?: string;
      source?: "registry" | "env" | "system_config";
    };
    if (!data.baseUrl) return null;
    const source =
      data.source === "registry"
        ? "registry"
        : data.source === "system_config"
          ? "system_config"
          : "env";
    return {
      baseUrl: data.baseUrl.replace(/\/$/, ""),
      source,
    };
  } catch {
    return null;
  }
}

export type FinanceHandoffResult =
  | { ok: true; url: string }
  | { ok: false; reason: "needs_relogin" | "finance_unavailable" | "handoff_failed" };

const SAFE_RELATIVE_PATH = /^\/[A-Za-z0-9/_?=&%-]*$/;

export function isSafeFinanceHandoffNextPath(nextPath: string): boolean {
  return SAFE_RELATIVE_PATH.test(nextPath);
}

/** One-time ticket handoff only — no client-held CP JWT in query strings. */
export async function buildFinanceHandoffUrl(
  nextPath?: string,
): Promise<FinanceHandoffResult> {
  const base = financeWebUrl();
  if (!base) return { ok: false, reason: "finance_unavailable" };

  if (!(await ensureOrchSession())) {
    return { ok: false, reason: "needs_relogin" };
  }

  const url = new URL("/auth/cp-handoff", base.replace(/\/$/, ""));
  if (nextPath && isSafeFinanceHandoffNextPath(nextPath)) {
    url.searchParams.set("next", nextPath);
  }
  try {
    const res = await orchFetch("/auth/finance-handoff", {
      method: "POST",
    });
    if (res.ok) {
      const data = (await res.json()) as { ticket?: string };
      if (data.ticket) {
        url.searchParams.set("ticket", data.ticket);
        return { ok: true, url: url.toString() };
      }
      return { ok: false, reason: "handoff_failed" };
    }
    if (res.status === 401) {
      return { ok: false, reason: "needs_relogin" };
    }
    return { ok: false, reason: "handoff_failed" };
  } catch {
    return { ok: false, reason: "handoff_failed" };
  }
}