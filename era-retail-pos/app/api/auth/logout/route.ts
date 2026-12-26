import { NextResponse } from "next/server";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
} from "@era/satellite-kit";
import { cookies } from "next/headers";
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
  const jar = await cookies();
  const cleared = { maxAge: 0 };
  const access = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  const refresh = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
  res.cookies.set(access, "", { ...cleared, httpOnly: true, path: "/" });
  res.cookies.set(refresh, "", { ...cleared, httpOnly: true, path: "/" });
  return res;
}
