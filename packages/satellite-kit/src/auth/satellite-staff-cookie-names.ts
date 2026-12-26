import {
  staffSessionCookieAttributes,
  staffSessionCookieName,
  type StaffSessionServiceKey,
} from "@era/contracts";

/** Access JWT httpOnly cookie (`era_<service>_session`). */
export function satelliteStaffAccessCookieName(
  service: StaffSessionServiceKey,
): string {
  return staffSessionCookieName(service);
}

/** BFF-only refresh transport (`era_<service>_refresh`). */
export function satelliteStaffRefreshCookieName(
  service: StaffSessionServiceKey,
): string {
  const base = staffSessionCookieName(service);
  return base.replace(/_session$/, "_refresh");
}

function cookieOpts(maxAgeSec: number): ReturnType<typeof staffSessionCookieAttributes> {
  return staffSessionCookieAttributes({
    maxAgeSec,
    production: process.env.NODE_ENV === "production",
  });
}

export function satelliteStaffAccessCookieOptions(
  service: StaffSessionServiceKey,
): ReturnType<typeof staffSessionCookieAttributes> {
  return cookieOpts(60 * 60 * 8);
}

export function satelliteStaffRefreshCookieOptions(
  service: StaffSessionServiceKey,
): ReturnType<typeof staffSessionCookieAttributes> {
  return cookieOpts(60 * 60 * 24 * 7);
}

export function satelliteStaffClearCookieOptions(
  service: StaffSessionServiceKey,
): ReturnType<typeof staffSessionCookieAttributes> & { maxAge: 0 } {
  return { ...cookieOpts(0), maxAge: 0 };
}