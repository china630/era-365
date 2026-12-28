import { staffSessionCookieName, staffSessionCookieAttributes } from "@era/contracts";

export const ORCH_ACCESS_COOKIE = staffSessionCookieName("orchestrator");
/** BFF-only refresh transport (not a satellite staff API session). */
export const ORCH_REFRESH_COOKIE = "era_orchestrator_refresh";

export function orchAccessCookieOptions(maxAgeSec = 60 * 60 * 12) {
  return staffSessionCookieAttributes({
    maxAgeSec,
    production: process.env.NODE_ENV === "production",
  });
}

export function orchRefreshCookieOptions(maxAgeSec = 60 * 60 * 24 * 7) {
  return staffSessionCookieAttributes({
    maxAgeSec,
    production: process.env.NODE_ENV === "production",
  });
}

export function clearOrchCookieOptions() {
  return staffSessionCookieAttributes({
    maxAgeSec: 0,
    production: process.env.NODE_ENV === "production",
  });
}