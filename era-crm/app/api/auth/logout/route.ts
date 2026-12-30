import { NextResponse } from "next/server";
import {
  forwardSatelliteStaffLogoutToNest,
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
  satelliteStaffBffClearCookieOptions,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { satNestApiUrl, readSatBffTokens } from "@/lib/sat-bff-server";

export async function POST() {
  const { accessToken, refreshToken } = await readSatBffTokens();
  await forwardSatelliteStaffLogoutToNest({
    nestLogoutUrl: satNestApiUrl("/api/auth/logout"),
    service: SAT_STAFF_SERVICE,
    accessToken,
    refreshToken,
  });
  const res = NextResponse.json({ ok: true });
  const clearOpts = satelliteStaffBffClearCookieOptions(SAT_STAFF_SERVICE);
  const access = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  const refresh = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
  res.cookies.set(access, "", clearOpts);
  res.cookies.set(refresh, "", clearOpts);
  return res;
}