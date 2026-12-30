import { randomUUID } from "crypto";
import type { StaffSessionServiceKey } from "@era/contracts";
import type { ExpressCookieResponse } from "./express-cookie-response";
import { signSatelliteSession, type SatelliteSessionPayload } from "./session";
import { signSatelliteRefreshToken } from "./satellite-staff-refresh";
import { setSatelliteStaffSessionCookiesForClient } from "./satellite-staff-express-cookies";
import { stripSatelliteStaffTokensFromBody } from "./strip-satellite-staff-tokens";
import type { KitHeaderSource } from "../http/kit-call";
import { wantsStaffLoginTokenInBody } from "./staff-standalone-token";

export async function finishUnifiedStaffLoginCookies<T extends Record<string, unknown>>(input: {
  res: ExpressCookieResponse;
  service: StaffSessionServiceKey;
  orchestratorUserId: string;
  sessionVersion: number;
  session: Omit<SatelliteSessionPayload, "sub" | "sessionVersion">;
  jsonBody: T;
  /** When set, controls whether token fields stay in the JSON body (standalone apps). */
  exposeTokensInBody?: boolean;
  headers?: KitHeaderSource | Headers;
  loginBody?: unknown;
}): Promise<Record<string, unknown>> {
  const sessionSid = randomUUID();
  const accessToken = await signSatelliteSession({
    ...input.session,
    sub: input.orchestratorUserId,
    sessionVersion: input.sessionVersion,
    sid: sessionSid,
  });
  const refreshToken = await signSatelliteRefreshToken({
    sub: input.orchestratorUserId,
    organizationId: input.session.organizationId ?? null,
    sessionVersion: input.sessionVersion,
    sid: sessionSid,
  });
  setSatelliteStaffSessionCookiesForClient(
    input.res,
    input.service,
    { accessToken, refreshToken },
    input.headers,
  );
  const merged = {
    ...input.jsonBody,
    token: accessToken,
    accessToken,
    refreshToken,
  };
  const expose =
    input.exposeTokensInBody ??
    wantsStaffLoginTokenInBody(input.headers, input.loginBody);
  if (expose) return merged;
  return stripSatelliteStaffTokensFromBody(merged) as Record<string, unknown>;
}