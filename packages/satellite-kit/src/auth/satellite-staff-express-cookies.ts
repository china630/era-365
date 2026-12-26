import type { StaffSessionServiceKey } from "@era/contracts";
import type { ExpressCookieResponse } from "./express-cookie-response";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffAccessCookieOptions,
  satelliteStaffClearCookieOptions,
  satelliteStaffRefreshCookieName,
  satelliteStaffRefreshCookieOptions,
} from "./satellite-staff-cookie-names";

export function setSatelliteStaffSessionCookies(
  res: ExpressCookieResponse,
  service: StaffSessionServiceKey,
  tokens: { accessToken: string; refreshToken: string },
): void {
  res.cookie(
    satelliteStaffAccessCookieName(service),
    tokens.accessToken,
    satelliteStaffAccessCookieOptions(service),
  );
  res.cookie(
    satelliteStaffRefreshCookieName(service),
    tokens.refreshToken,
    satelliteStaffRefreshCookieOptions(service),
  );
}

export function clearSatelliteStaffSessionCookies(
  res: ExpressCookieResponse,
  service: StaffSessionServiceKey,
): void {
  const cleared = satelliteStaffClearCookieOptions(service);
  res.clearCookie(satelliteStaffAccessCookieName(service), cleared);
  res.clearCookie(satelliteStaffRefreshCookieName(service), cleared);
}