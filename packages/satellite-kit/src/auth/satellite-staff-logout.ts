import type { StaffSessionServiceKey } from "@era/contracts";
import type { ExpressCookieResponse } from "./express-cookie-response";
import { clearSatelliteStaffSessionCookiesWithLegacy } from "./satellite-staff-express-cookies";
import { revokeStaffSessionTokens } from "./staff-session-revocation";

/** Clear httpOnly staff cookies and revoke the current staff session (not global sessionVersion). */
export async function finishSatelliteStaffLogout(input: {
  res: ExpressCookieResponse;
  service: StaffSessionServiceKey;
  accessToken?: string | null;
  refreshToken?: string | null;
}): Promise<void> {
  await revokeStaffSessionTokens({
    accessToken: input.accessToken,
    refreshToken: input.refreshToken,
  });
  clearSatelliteStaffSessionCookiesWithLegacy(input.res, input.service);
}