import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  authCookieName,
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
  const authz = req.headers.get("authorization");

  const cookieParts: string[] = [];
  const accessName = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
  if (accessToken) cookieParts.push(`${accessName}=${accessToken}`);
  if (refreshToken) cookieParts.push(`${refreshName}=${refreshToken}`);
  if (legacy) cookieParts.push(`${authCookieName()}=${legacy}`);

  const headers: Record<string, string> = {};
  if (cookieParts.length) headers.Cookie = cookieParts.join("; ");
  if (authz) headers.Authorization = authz;

  if (cookieParts.length || authz) {
    await fetch(satNestApiUrl("/api/auth/logout"), {
      method: "POST",
      headers,
    }).catch(() => undefined);
  }

  const res = NextResponse.json({ ok: true });
  const clearOpts = satelliteStaffBffClearCookieOptions(SAT_STAFF_SERVICE);
  res.cookies.set(accessName, "", clearOpts);
  res.cookies.set(refreshName, "", clearOpts);
  res.cookies.set(authCookieName(), "", clearOpts);
  return res;
}