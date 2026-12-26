import { NextRequest, NextResponse } from "next/server";
import {
  finAccessCookieOptions,
  finCpAccessCookieOptions,
  finCpRefreshCookieOptions,
  finRefreshCookieOptions,
  FIN_ACCESS_COOKIE,
  FIN_CP_ACCESS_COOKIE,
  FIN_CP_REFRESH_COOKIE,
  FIN_REFRESH_COOKIE,
} from "../../../../lib/fin-bff-cookies";
import { sessionUserFromAccessToken } from "../../../../lib/fin-bff-jwt";
import { finApiUrl, readFinBffTokens } from "../../../../lib/fin-bff-server";

export async function POST(req: NextRequest) {
  const { accessToken } = await readFinBffTokens();
  if (!accessToken) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { organizationId?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body.organizationId?.trim()) {
    return NextResponse.json({ error: "organizationId required" }, { status: 400 });
  }

  const upstream = await fetch(finApiUrl("/api/auth/switch"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ organizationId: body.organizationId }),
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
    cpAccessToken?: string;
    cpRefreshToken?: string;
    user?: Record<string, unknown>;
    organizations?: unknown;
    access?: unknown;
    expiresAt?: string;
  };
  if (!data.accessToken) {
    return NextResponse.json({ error: "No access token" }, { status: 502 });
  }

  const jwtUser = sessionUserFromAccessToken(data.accessToken);
  const user =
    jwtUser ??
    (data.user && typeof data.user === "object"
      ? data.user
      : null);

  const res = NextResponse.json({
    authenticated: true,
    user,
    organizations: data.organizations ?? [],
    access: data.access ?? null,
    expiresAt: data.expiresAt ?? null,
  });
  res.cookies.set(FIN_ACCESS_COOKIE, data.accessToken, finAccessCookieOptions());
  if (data.refreshToken) {
    res.cookies.set(FIN_REFRESH_COOKIE, data.refreshToken, finRefreshCookieOptions());
  }
  if (data.cpAccessToken) {
    res.cookies.set(
      FIN_CP_ACCESS_COOKIE,
      data.cpAccessToken,
      finCpAccessCookieOptions(),
    );
  }
  if (data.cpRefreshToken) {
    res.cookies.set(
      FIN_CP_REFRESH_COOKIE,
      data.cpRefreshToken,
      finCpRefreshCookieOptions(),
    );
  }
  return res;
}