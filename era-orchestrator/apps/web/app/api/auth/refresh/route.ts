import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  orchAccessCookieOptions,
  orchRefreshCookieOptions,
  ORCH_ACCESS_COOKIE,
  ORCH_REFRESH_COOKIE,
} from "../../../../lib/orch-bff-cookies";
import { orchApiUrl } from "../../../../lib/orch-bff-server";

export async function POST() {
  const jar = await cookies();
  const refreshToken = jar.get(ORCH_REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    return NextResponse.json({ error: "No refresh session" }, { status: 401 });
  }
  const upstream = await fetch(orchApiUrl("/auth/token/refresh"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  const text = await upstream.text();
  if (!upstream.ok) {
    const cleared = NextResponse.json({ error: "Refresh failed" }, { status: 401 });
    cleared.cookies.set(ORCH_ACCESS_COOKIE, "", { path: "/", maxAge: 0 });
    cleared.cookies.set(ORCH_REFRESH_COOKIE, "", { path: "/", maxAge: 0 });
    return cleared;
  }
  const data = JSON.parse(text) as {
    accessToken?: string;
    refreshToken?: string;
  };
  if (!data.accessToken) {
    return NextResponse.json({ error: "No access token" }, { status: 502 });
  }
  const res = NextResponse.json({ accessToken: data.accessToken });
  res.cookies.set(ORCH_ACCESS_COOKIE, data.accessToken, orchAccessCookieOptions());
  if (data.refreshToken) {
    res.cookies.set(
      ORCH_REFRESH_COOKIE,
      data.refreshToken,
      orchRefreshCookieOptions(),
    );
  }
  return res;
}