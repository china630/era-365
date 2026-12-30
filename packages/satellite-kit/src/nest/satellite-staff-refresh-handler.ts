import type { StaffSessionServiceKey } from "@era/contracts";
import type { ExpressCookieResponse } from "../auth/express-cookie-response";
import {
  setSatelliteStaffSessionCookies,
  clearSatelliteStaffSessionCookies,
} from "../auth/satellite-staff-express-cookies";
import {
  satelliteStaffRefreshCookieName,
} from "../auth/satellite-staff-cookie-names";
import {
  assertLiveSessionVersion,
  signSatelliteRefreshToken,
  verifySatelliteRefreshToken,
} from "../auth/satellite-staff-refresh";
import { signSatelliteSession, type SatelliteSessionPayload } from "../auth/session";
import { stripSatelliteStaffTokensFromBody } from "../auth/strip-satellite-staff-tokens";
import { readCookieHeader } from "../auth/cookie-header";
import {
  ensureStaffSessionRevocationRedisReadyForRefresh,
  isStaffBearerTokenRevoked,
  isStaffSessionSidRevoked,
  StaffSessionRevocationRedisUnavailableError,
} from "../auth/staff-session-revocation";
import { runWithSatelliteTenant } from "../tenancy/satellite-tenant-context";

export type StaffRefreshUserRow = {
  id: string;
  sessionVersion?: number | null;
  active: boolean;
  sessionPayload: Omit<SatelliteSessionPayload, "sessionVersion" | "sub"> & {
    sub?: string;
  };
};

type RefreshRequest = {
  cookies?: Record<string, string | undefined>;
  headers?: { cookie?: string | null | undefined };
};

function refreshTokenFromRequest(
  req: RefreshRequest,
  cookieName: string,
): string | undefined {
  const fromBag = req.cookies?.[cookieName];
  if (fromBag) return fromBag;
  const header =
    req.headers?.cookie ??
    (req as { headers?: { get?: (name: string) => string | null } }).headers?.get?.(
      "cookie",
    );
  if (typeof header === "string" && header.length > 0) {
    return readCookieHeader(header)[cookieName];
  }
  return undefined;
}

export async function handleSatelliteStaffRefreshRequest(input: {
  req: RefreshRequest;
  res: ExpressCookieResponse;
  service: StaffSessionServiceKey;
  loadUserForRefresh: (sub: string, organizationId: string | null) => Promise<StaffRefreshUserRow | null>;
}): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: number; body: Record<string, unknown> }> {
  const cookieName = satelliteStaffRefreshCookieName(input.service);
  const token = refreshTokenFromRequest(input.req, cookieName);
  if (!token) {
    return { ok: false, status: 401, body: { error: "Missing refresh token" } };
  }
  let refreshClaims;
  try {
    await ensureStaffSessionRevocationRedisReadyForRefresh();
    refreshClaims = await verifySatelliteRefreshToken(token);
    const refreshRevoked = refreshClaims.sid?.trim()
      ? await isStaffSessionSidRevoked(refreshClaims.sid, { forRefresh: true })
      : await isStaffBearerTokenRevoked(token, { forRefresh: true });
    if (refreshRevoked) {
      clearSatelliteStaffSessionCookies(input.res, input.service);
      return { ok: false, status: 401, body: { error: "Session revoked" } };
    }
  } catch (err) {
    if (
      err instanceof Error &&
      err.name === StaffSessionRevocationRedisUnavailableError.name
    ) {
      return {
        ok: false,
        status: 503,
        body: { error: "Session revocation store unavailable" },
      };
    }
    clearSatelliteStaffSessionCookies(input.res, input.service);
    return { ok: false, status: 401, body: { error: "Invalid refresh token" } };
  }
  const organizationId = refreshClaims.organizationId?.trim() || null;
  const user = organizationId
    ? await runWithSatelliteTenant({ organizationId }, async () =>
        await input.loadUserForRefresh(refreshClaims.sub, organizationId),
      )
    : await input.loadUserForRefresh(refreshClaims.sub, refreshClaims.organizationId);
  if (!user?.active) {
    clearSatelliteStaffSessionCookies(input.res, input.service);
    return { ok: false, status: 401, body: { error: "User not found" } };
  }
  try {
    assertLiveSessionVersion(user.sessionVersion, refreshClaims.sessionVersion);
  } catch {
    clearSatelliteStaffSessionCookies(input.res, input.service);
    return { ok: false, status: 401, body: { error: "Session revoked" } };
  }
  const sessionVersion = user.sessionVersion ?? refreshClaims.sessionVersion ?? 0;
  const sub =
    user.sessionPayload.sub?.trim() || refreshClaims.sub?.trim() || user.id;
  const sessionSid = refreshClaims.sid?.trim();
  const accessToken = await signSatelliteSession({
    ...user.sessionPayload,
    sub,
    sessionVersion,
    ...(sessionSid ? { sid: sessionSid } : {}),
  });
  const refreshToken = await signSatelliteRefreshToken({
    sub: refreshClaims.sub,
    organizationId: refreshClaims.organizationId,
    sessionVersion,
    ...(sessionSid ? { sid: sessionSid } : {}),
  });
  setSatelliteStaffSessionCookies(input.res, input.service, {
    accessToken,
    refreshToken,
  });
  const body = stripSatelliteStaffTokensFromBody({
    user: { id: refreshClaims.sub },
    authenticated: true,
    accessToken,
    refreshToken,
  });
  return { ok: true, body };
}