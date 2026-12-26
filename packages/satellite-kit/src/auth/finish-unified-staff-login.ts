import type { StaffSessionServiceKey } from "@era/contracts";
import type { ExpressCookieResponse } from "./express-cookie-response";
import { signSatelliteSession, type SatelliteSessionPayload } from "./session";
import { signSatelliteRefreshToken } from "./satellite-staff-refresh";
import { setSatelliteStaffSessionCookies } from "./satellite-staff-express-cookies";
import { stripSatelliteStaffTokensFromBody } from "./strip-satellite-staff-tokens";

export async function finishUnifiedStaffLoginCookies<T extends Record<string, unknown>>(input: {
  res: ExpressCookieResponse;
  service: StaffSessionServiceKey;
  orchestratorUserId: string;
  sessionVersion: number;
  session: Omit<SatelliteSessionPayload, "sub" | "sessionVersion">;
  jsonBody: T;
}): Promise<Record<string, unknown>> {
  const accessToken = await signSatelliteSession({
    ...input.session,
    sub: input.orchestratorUserId,
    sessionVersion: input.sessionVersion,
  });
  const refreshToken = await signSatelliteRefreshToken({
    sub: input.orchestratorUserId,
    organizationId: input.session.organizationId ?? null,
    sessionVersion: input.sessionVersion,
  });
  setSatelliteStaffSessionCookies(input.res, input.service, {
    accessToken,
    refreshToken,
  });
  const merged = {
    ...input.jsonBody,
    token: accessToken,
    accessToken,
    refreshToken,
  };
  return stripSatelliteStaffTokensFromBody(merged) as Record<string, unknown>;
}