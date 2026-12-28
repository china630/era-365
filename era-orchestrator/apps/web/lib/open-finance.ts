import { financeWebUrl } from "@era/satellite-kit/platform/industry-modules";
import {
  buildSatelliteSsoLaunchUrlFromTicket,
  type SatelliteSsoTicket,
} from "@era/satellite-kit/auth/sso-launch";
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

/** HMAC satellite SSO launch — no CP handoff tickets or client-held JWTs. */
export async function buildFinanceHandoffUrl(
  nextPath?: string,
  organizationId?: string,
): Promise<FinanceHandoffResult> {
  const base = financeWebUrl();
  if (!base) return { ok: false, reason: "finance_unavailable" };

  if (!(await ensureOrchSession())) {
    return { ok: false, reason: "needs_relogin" };
  }

  try {
    const ticketRes = await orchFetch("/auth/satellite-sso-ticket", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        organizationId ? { organizationId } : {},
      ),
    });
    if (ticketRes.status === 401) {
      return { ok: false, reason: "needs_relogin" };
    }
    if (!ticketRes.ok) {
      return { ok: false, reason: "handoff_failed" };
    }
    const ticket = (await ticketRes.json()) as SatelliteSsoTicket;
    let url = buildSatelliteSsoLaunchUrlFromTicket(base.replace(/\/$/, ""), ticket);
    if (nextPath && isSafeFinanceHandoffNextPath(nextPath)) {
      const parsed = new URL(url);
      parsed.searchParams.set("next", nextPath);
      url = parsed.toString();
    }
    return { ok: true, url };
  } catch {
    return { ok: false, reason: "handoff_failed" };
  }
}