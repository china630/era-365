import { NextResponse } from "next/server";
import {
  sessionUserFromVerifiedSatelliteAccessToken,
  satelliteAccessExpiresAtMs,
} from "@era/satellite-kit";
import { readSatBffTokens, satNestApiUrl } from "@/lib/sat-bff-server";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import {
  parseSatelliteStaffCookiesFromUpstreamHeaders,
  satelliteStaffAccessCookieOptions,
  satelliteStaffRefreshCookieOptions,
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
} from "@era/satellite-kit";

export async function GET() {
  let { accessToken, refreshToken } = await readSatBffTokens();
  let user = accessToken ? await sessionUserFromVerifiedSatelliteAccessToken(accessToken) : null;
  if ((!accessToken || !user) && refreshToken) {
    const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
    const upstream = await fetch(satNestApiUrl("/api/auth/refresh"), {
      method: "POST",
      headers: { Cookie: `${refreshName}=${refreshToken}` },
    });
    if (upstream.status === 503) {
      return NextResponse.json(
        { error: "Session revocation store unavailable" },
        { status: 503 },
      );
    }
    if (upstream.ok) {
      const cookies = parseSatelliteStaffCookiesFromUpstreamHeaders(
        upstream.headers,
        SAT_STAFF_SERVICE,
      );
      accessToken = cookies.accessToken ?? null;
      user = accessToken ? await sessionUserFromVerifiedSatelliteAccessToken(accessToken) : null;
      if (accessToken && user) {
        const res = NextResponse.json({
          authenticated: true,
          user,
          expiresAt: satelliteAccessExpiresAtMs(accessToken),
        });
        const accessName = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
        res.cookies.set(accessName, accessToken, satelliteStaffAccessCookieOptions(SAT_STAFF_SERVICE));
        if (cookies.refreshToken) {
          res.cookies.set(
            refreshName,
            cookies.refreshToken,
            satelliteStaffRefreshCookieOptions(SAT_STAFF_SERVICE),
          );
        }
        return res;
      }
    }
  }
  if (!accessToken || !user) {
    return NextResponse.json({ authenticated: false, user: null });
  }
  return NextResponse.json({
    authenticated: true,
    user,
    expiresAt: satelliteAccessExpiresAtMs(accessToken),
  });
}
