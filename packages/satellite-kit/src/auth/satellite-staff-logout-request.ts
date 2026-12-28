import type { StaffSessionServiceKey } from "@era/contracts";
import type { CookieReader } from "./middleware-helpers";
import type { ExpressCookieResponse } from "./express-cookie-response";
import { expressKitHeaders } from "../http/kit-call";
import { finishSatelliteStaffLogout } from "./satellite-staff-logout";
import {
  getBearerOrCookieToken,
  type HeaderReader,
} from "./middleware-helpers";
import {
  authCookieName,
  verifySatelliteSession,
} from "./session";
import {
  satelliteStaffRefreshCookieName,
  satelliteStaffAccessCookieName,
} from "./satellite-staff-cookie-names";
import { verifySatelliteRefreshToken } from "./satellite-staff-refresh";

type HeaderBag =
  | Headers
  | { get(name: string): string | null }
  | { headers?: Record<string, unknown>; get?: (name: string) => string | undefined };

/** Logout without route guards: revoke current token sids and clear cookies. */
export async function handleSatelliteStaffLogoutRequest(input: {
  res: ExpressCookieResponse;
  service: StaffSessionServiceKey;
  cookies: CookieReader;
  headers: HeaderBag;
  cookieName?: string;
  refreshCookieName?: string;
}): Promise<void> {
  const headers: HeaderReader =
    input.headers instanceof Headers ||
    typeof (input.headers as { get?: unknown }).get === "function"
      ? (input.headers as { get: (name: string) => string | null })
      : expressKitHeaders(input.headers as Parameters<typeof expressKitHeaders>[0]);

  const accessName = input.cookieName ?? satelliteStaffAccessCookieName(input.service);
  const refreshName =
    input.refreshCookieName ?? satelliteStaffRefreshCookieName(input.service);
  const accessToken = getBearerOrCookieToken(input.cookies, headers, accessName);
  const refreshToken = getBearerOrCookieToken(input.cookies, headers, refreshName);

  await finishSatelliteStaffLogout({
    res: input.res,
    service: input.service,
    accessToken,
    refreshToken,
  });
}

export async function parseStaffLogoutTokenPinFlag(input: {
  cookies: CookieReader;
  headers: HeaderBag;
  cookieName?: string;
}): Promise<boolean | null> {
  const headers: HeaderReader =
    input.headers instanceof Headers ||
    typeof (input.headers as { get?: unknown }).get === "function"
      ? (input.headers as { get: (name: string) => string | null })
      : expressKitHeaders(input.headers as Parameters<typeof expressKitHeaders>[0]);
  const token = getBearerOrCookieToken(
    input.cookies,
    headers,
    input.cookieName ?? authCookieName(),
  );
  if (!token) return null;
  try {
    return (await verifySatelliteSession(token)).pin === true;
  } catch {
    return null;
  }
}