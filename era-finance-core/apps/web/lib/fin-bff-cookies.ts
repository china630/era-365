import { staffSessionCookieName, staffSessionCookieAttributes } from "@era/contracts";

export const FIN_ACCESS_COOKIE = staffSessionCookieName("finance_core");
/** BFF-only refresh transport (not forwarded to browser JS). */
export const FIN_REFRESH_COOKIE = "era_finance_refresh";

/** httpOnly Orchestrator JWTs for Next.js `/cp` proxy only. */
export const FIN_CP_ACCESS_COOKIE = "era_finance_cp_access";
export const FIN_CP_REFRESH_COOKIE = "era_finance_cp_refresh";

export function finAccessCookieOptions(maxAgeSec = 60 * 60 * 8) {
  return staffSessionCookieAttributes({
    maxAgeSec,
    production: process.env.NODE_ENV === "production",
  });
}

export function finRefreshCookieOptions(maxAgeSec = 60 * 60 * 24 * 7) {
  return staffSessionCookieAttributes({
    maxAgeSec,
    production: process.env.NODE_ENV === "production",
  });
}

export function finCpAccessCookieOptions(maxAgeSec = 60 * 60 * 12) {
  return staffSessionCookieAttributes({
    maxAgeSec,
    production: process.env.NODE_ENV === "production",
  });
}

export function finCpRefreshCookieOptions(maxAgeSec = 60 * 60 * 24 * 7) {
  return staffSessionCookieAttributes({
    maxAgeSec,
    production: process.env.NODE_ENV === "production",
  });
}

export function clearFinCookieOptions() {
  return staffSessionCookieAttributes({
    maxAgeSec: 0,
    production: process.env.NODE_ENV === "production",
  });
}