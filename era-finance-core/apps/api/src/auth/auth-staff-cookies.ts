import {
  staffSessionCookieAttributes,
  staffSessionCookieName,
} from "@era/contracts";
import type { Response } from "express";

/** Finance ERP staff access JWT (httpOnly). */
export const FINANCE_STAFF_ACCESS_COOKIE = staffSessionCookieName("finance_core");

/** BFF-only refresh transport for Finance staff session. */
export const FINANCE_STAFF_REFRESH_COOKIE = "era_finance_refresh";

/** httpOnly Orchestrator tokens for Next.js CP proxy (not sent to Finance Nest). */
export const FINANCE_CP_ACCESS_COOKIE = "era_finance_cp_access";
export const FINANCE_CP_REFRESH_COOKIE = "era_finance_cp_refresh";

function cookieOpts(maxAgeSec: number) {
  return staffSessionCookieAttributes({
    maxAgeSec,
    production: process.env.NODE_ENV === "production",
  });
}

export function setFinanceStaffSessionCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string },
): void {
  const accessOpts = cookieOpts(60 * 60 * 8);
  const refreshOpts = cookieOpts(60 * 60 * 24 * 7);
  res.cookie(FINANCE_STAFF_ACCESS_COOKIE, tokens.accessToken, accessOpts);
  res.cookie(FINANCE_STAFF_REFRESH_COOKIE, tokens.refreshToken, refreshOpts);
}

export function setFinanceCpProxyCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken?: string },
): void {
  res.cookie(FINANCE_CP_ACCESS_COOKIE, tokens.accessToken, cookieOpts(60 * 60 * 12));
  if (tokens.refreshToken) {
    res.cookie(
      FINANCE_CP_REFRESH_COOKIE,
      tokens.refreshToken,
      cookieOpts(60 * 60 * 24 * 7),
    );
  }
}

export function clearFinanceStaffSessionCookies(res: Response): void {
  const cleared = cookieOpts(0);
  res.clearCookie(FINANCE_STAFF_ACCESS_COOKIE, cleared);
  res.clearCookie(FINANCE_STAFF_REFRESH_COOKIE, cleared);
  res.clearCookie(FINANCE_CP_ACCESS_COOKIE, cleared);
  res.clearCookie(FINANCE_CP_REFRESH_COOKIE, cleared);
  res.clearCookie("refresh_token", { path: "/" });
}

/** Strip bearer material from login/refresh/switch JSON bodies. */
export function stripStaffTokensFromLoginBody<T extends Record<string, unknown>>(
  out: T,
): Omit<T, "accessToken" | "refreshToken" | "cpAccessToken" | "cpRefreshToken"> {
  const {
    accessToken: _a,
    refreshToken: _r,
    cpAccessToken: _cpa,
    cpRefreshToken: _cpr,
    ...rest
  } = out;
  return rest;
}