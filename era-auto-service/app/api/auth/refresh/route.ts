import { NextResponse } from "next/server";
import { parseSatelliteStaffCookiesFromUpstreamHeaders } from "@era/satellite-kit";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
  satelliteStaffAccessCookieOptions,
  satelliteStaffRefreshCookieOptions,
  sessionUserFromSatelliteAccessToken,
  satelliteAccessExpiresAtMs,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { readSatBffTokens, satNestApiUrl } from "@/lib/sat-bff-server";

export async function POST() {
  const { refreshToken } = await readSatBffTokens();
  if (!refreshToken) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
  const upstream = await fetch(satNestApiUrl("/api/auth/refresh"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: `${refreshName}=${refreshToken}`,
    },
  });
  if (upstream.status === 503) {
    return NextResponse.json(
      { error: "Session revocation store unavailable" },
      { status: 503 },
    );
  }
  if (!upstream.ok) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  const cookies = parseSatelliteStaffCookiesFromUpstreamHeaders(
    upstream.headers,
    SAT_STAFF_SERVICE,
  );
  if (!cookies.accessToken) {
    return NextResponse.json({ error: "No access token" }, { status: 502 });
  }
  const user = sessionUserFromSatelliteAccessToken(cookies.accessToken);
  const res = NextResponse.json({
    authenticated: true,
    user,
    expiresAt: satelliteAccessExpiresAtMs(cookies.accessToken),
  });
  const accessName = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  res.cookies.set(accessName, cookies.accessToken, satelliteStaffAccessCookieOptions(SAT_STAFF_SERVICE));
  if (cookies.refreshToken) {
    res.cookies.set(refreshName, cookies.refreshToken, satelliteStaffRefreshCookieOptions(SAT_STAFF_SERVICE));
  }
  return res;
}
