import { UnauthorizedException } from "@nestjs/common";

export function readCookieHeader(header: string | null | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    cookies[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
  }
  return cookies;
}

export const SATELLITE_STAFF_SESSION = "satelliteStaffSession";

/** Jest stand-in so route tests do not load the real kit (jose ESM). */
export class SatelliteStaffSessionGuard {
  async canActivate(): Promise<boolean> {
    throw new UnauthorizedException();
  }
}
