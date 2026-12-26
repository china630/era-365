import { NextResponse } from "next/server";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
  satelliteStaffBffClearCookieOptions,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { satNestApiUrl, readSatBffTokens } from "@/lib/sat-bff-server";

export async function POST() {
  const { accessToken } = await readSatBffTokens();
  if (accessToken) {
    await fetch(satNestApiUrl("/api/auth/logout"), {
      method: "POST",
      headers: {
        Cookie: `${satelliteStaffAccessCookieName(SAT_STAFF_SERVICE)}=${accessToken}`,
      },
    }).catch(() => undefined);
  }
  const res = NextResponse.json({ ok: true });
    const clearOpts = satelliteStaffBffClearCookieOptions(SAT_STAFF_SERVICE);
  const access = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  const refresh = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
  res.cookies.set(access, "", clearOpts);
  res.cookies.set(refresh, "", clearOpts);
  return res;
}
