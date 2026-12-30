import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  authCookieName,
  forwardSatelliteStaffLogoutToNest,
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
  satelliteStaffBffClearCookieOptions,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { satNestApiUrl, readSatBffTokens } from "@/lib/sat-bff-server";

export async function POST(req: NextRequest) {
  const { accessToken, refreshToken } = await readSatBffTokens();
  const jar = await cookies();
  const legacy =
    jar.get(authCookieName())?.value ?? jar.get("era_session")?.value ?? null;
  const extraCookiePairs: Array<{ name: string; value: string }> = [];
  if (legacy) {
    extraCookiePairs.push({ name: authCookieName(), value: legacy });
  }

  await forwardSatelliteStaffLogoutToNest({
    nestLogoutUrl: satNestApiUrl("/api/auth/logout"),
    service: SAT_STAFF_SERVICE,
    accessToken,
    refreshToken,
    extraCookiePairs,
    authorizationHeader: req.headers.get("authorization"),
  });

  const res = NextResponse.json({ ok: true });
  const clearOpts = satelliteStaffBffClearCookieOptions(SAT_STAFF_SERVICE);
  res.cookies.set(satelliteStaffAccessCookieName(SAT_STAFF_SERVICE), "", clearOpts);
  res.cookies.set(satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE), "", clearOpts);
  res.cookies.set(authCookieName(), "", clearOpts);
  return res;
}