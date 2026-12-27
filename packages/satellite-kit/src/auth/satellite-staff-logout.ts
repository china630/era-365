import type { StaffSessionServiceKey } from "@era/contracts";
import { decodeJwt } from "jose";
import type { ExpressCookieResponse } from "./express-cookie-response";
import { clearSatelliteStaffSessionCookiesWithLegacy } from "./satellite-staff-express-cookies";
import { revokeStaffSessionSid } from "./staff-session-revocation";

function revokeTokenSid(token: string | null | undefined): void {
  if (!token?.trim()) return;
  try {
    const decoded = decodeJwt(token.trim());
    const sid =
      (typeof decoded.jti === "string" && decoded.jti.trim()) || undefined;
    if (!sid) return;
    const expSec = typeof decoded.exp === "number" ? decoded.exp : 0;
    const expiresAtMs =
      expSec > 0 ? expSec * 1000 : Date.now() + 8 * 60 * 60 * 1000;
    revokeStaffSessionSid(sid, expiresAtMs);
  } catch {
    /* ignore malformed token */
  }
}

/** Clear httpOnly staff cookies and revoke current access/refresh token sids (not global sessionVersion). */
export async function finishSatelliteStaffLogout(input: {
  res: ExpressCookieResponse;
  service: StaffSessionServiceKey;
  accessToken?: string | null;
  refreshToken?: string | null;
}): Promise<void> {
  revokeTokenSid(input.accessToken);
  revokeTokenSid(input.refreshToken);
  clearSatelliteStaffSessionCookiesWithLegacy(input.res, input.service);
}