import type { StaffSessionServiceKey } from "@era/contracts";
import type { ExpressCookieResponse } from "./express-cookie-response";
import { authCookieName } from "./session";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffAccessCookieOptions,
  satelliteStaffClearCookieOptions,
  satelliteStaffRefreshCookieName,
  satelliteStaffRefreshCookieOptions,
} from "./satellite-staff-cookie-names";
import type { KitHeaderSource } from "../http/kit-call";
import { wantsLabLegacyStaffSessionCookies } from "./staff-standalone-token";

/** Express `res.cookie` maxAge is milliseconds; contracts use seconds. */
function expressCookieOpts(
  attrs: ReturnType<typeof satelliteStaffAccessCookieOptions>,
): Record<string, unknown> {
  const { maxAge, ...rest } = attrs;
  return {
    ...rest,
    ...(maxAge != null ? { maxAge: maxAge * 1000 } : {}),
  };
}

export function setSatelliteStaffSessionCookies(
  res: ExpressCookieResponse,
  service: StaffSessionServiceKey,
  tokens: { accessToken: string; refreshToken: string },
): void {
  res.cookie(
    satelliteStaffAccessCookieName(service),
    tokens.accessToken,
    expressCookieOpts(satelliteStaffAccessCookieOptions(service)),
  );
  res.cookie(
    satelliteStaffRefreshCookieName(service),
    tokens.refreshToken,
    expressCookieOpts(satelliteStaffRefreshCookieOptions(service)),
  );
}

export function clearSatelliteStaffSessionCookies(
  res: ExpressCookieResponse,
  service: StaffSessionServiceKey,
): void {
  const cleared = expressCookieOpts(satelliteStaffClearCookieOptions(service));
  res.clearCookie(satelliteStaffAccessCookieName(service), cleared);
  res.clearCookie(satelliteStaffRefreshCookieName(service), cleared);
}

const LAB_LEGACY_ACCESS_COOKIE = "era_session";

/** Unified cookie names plus legacy `era_session` / `AUTH_COOKIE_NAME` for installed clients (lab connector). */
export function setSatelliteStaffSessionCookiesWithLegacy(
  res: ExpressCookieResponse,
  service: StaffSessionServiceKey,
  tokens: { accessToken: string; refreshToken: string },
): void {
  setSatelliteStaffSessionCookies(res, service, tokens);
  const opts = expressCookieOpts(satelliteStaffAccessCookieOptions(service));
  const refreshOpts = expressCookieOpts(
    satelliteStaffRefreshCookieOptions(service),
  );
  const unified = satelliteStaffAccessCookieName(service);
  const legacy = authCookieName();
  if (LAB_LEGACY_ACCESS_COOKIE !== unified) {
    res.cookie(LAB_LEGACY_ACCESS_COOKIE, tokens.accessToken, opts);
    res.cookie(`${LAB_LEGACY_ACCESS_COOKIE}_refresh`, tokens.refreshToken, refreshOpts);
  }
  if (legacy !== unified && legacy !== LAB_LEGACY_ACCESS_COOKIE) {
    res.cookie(legacy, tokens.accessToken, opts);
  }
}

export function setSatelliteStaffSessionCookiesForClient(
  res: ExpressCookieResponse,
  service: StaffSessionServiceKey,
  tokens: { accessToken: string; refreshToken: string },
  headers?: Headers | KitHeaderSource | Record<string, unknown>,
): void {
  if (wantsLabLegacyStaffSessionCookies(headers)) {
    setSatelliteStaffSessionCookiesWithLegacy(res, service, tokens);
  } else {
    setSatelliteStaffSessionCookies(res, service, tokens);
  }
}

export function clearSatelliteStaffSessionCookiesWithLegacy(
  res: ExpressCookieResponse,
  service: StaffSessionServiceKey,
): void {
  clearSatelliteStaffSessionCookies(res, service);
  const cleared = expressCookieOpts(satelliteStaffClearCookieOptions(service));
  res.clearCookie(LAB_LEGACY_ACCESS_COOKIE, cleared);
  res.clearCookie(`${LAB_LEGACY_ACCESS_COOKIE}_refresh`, cleared);
  const legacy = authCookieName();
  const unified = satelliteStaffAccessCookieName(service);
  if (legacy !== unified && legacy !== LAB_LEGACY_ACCESS_COOKIE) {
    res.clearCookie(legacy, cleared);
  }
}