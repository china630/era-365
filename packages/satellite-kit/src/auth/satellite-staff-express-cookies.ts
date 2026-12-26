import type { StaffSessionServiceKey } from "@era/contracts";
import type { ExpressCookieResponse } from "./express-cookie-response";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffAccessCookieOptions,
  satelliteStaffClearCookieOptions,
  satelliteStaffRefreshCookieName,
  satelliteStaffRefreshCookieOptions,
} from "./satellite-staff-cookie-names";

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