import { NextRequest, NextResponse } from "next/server";
import {
  clearOrchCookieOptions,
  orchAccessCookieOptions,
  orchRefreshCookieOptions,
  ORCH_ACCESS_COOKIE,
  ORCH_REFRESH_COOKIE,
} from "../../../../lib/orch-bff-cookies";
import { orchApiUrl } from "../../../../lib/orch-bff-server";

export async function POST(req: NextRequest) {
  let body: { email?: string; password?: string; organizationId?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const email = body.email?.trim() ?? "";
  const password = body.password ?? "";
  if (!email || !password) {
    return NextResponse.json({ error: "Missing credentials" }, { status: 400 });
  }

  const upstream = await fetch(orchApiUrl("/auth/login"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email,
      password,
      organizationId: body.organizationId,
    }),
  });
  const text = await upstream.text();
  if (!upstream.ok) {
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": "application/json" },
    });
  }
  const data = JSON.parse(text) as {
    accessToken?: string;
    refreshToken?: string;
    user?: Record<string, unknown>;
    claims?: Record<string, unknown>;
  };
  if (!data.accessToken) {
    return NextResponse.json({ error: "No access token" }, { status: 502 });
  }

  const res = NextResponse.json({
    user: data.user,
    claims: data.claims,
    accessToken: data.accessToken,
  });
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