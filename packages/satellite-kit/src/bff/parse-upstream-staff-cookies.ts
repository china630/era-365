import type { StaffSessionServiceKey } from "@era/contracts";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
} from "../auth/satellite-staff-cookie-names";

function cookieValueFromSetCookieLine(
  line: string,
  name: string,
): string | undefined {
  const prefix = `${name}=`;
  if (!line.startsWith(prefix)) return undefined;
  const rest = line.slice(prefix.length);
  const end = rest.indexOf(";");
  return (end === -1 ? rest : rest.slice(0, end)).trim() || undefined;
}

/** Parse staff access/refresh tokens from a Nest `Set-Cookie` response. */
export function parseSatelliteStaffCookiesFromUpstreamHeaders(
  headers: Headers,
  service: StaffSessionServiceKey,
): { accessToken?: string; refreshToken?: string } {
  const accessName = satelliteStaffAccessCookieName(service);
  const refreshName = satelliteStaffRefreshCookieName(service);
  const lines =
    typeof headers.getSetCookie === "function"
      ? headers.getSetCookie()
      : (() => {
          const single = headers.get("set-cookie");
          return single ? [single] : [];
        })();

  let accessToken: string | undefined;
  let refreshToken: string | undefined;
  for (const line of lines) {
    accessToken ??= cookieValueFromSetCookieLine(line, accessName);
    refreshToken ??= cookieValueFromSetCookieLine(line, refreshName);
  }
  return { accessToken, refreshToken };
}