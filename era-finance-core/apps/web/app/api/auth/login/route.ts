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
import { finApiUrl } from "../../../../lib/fin-bff-server";

type LoginUpstream = {
  accessToken?: string;
  refreshToken?: string;
  cpAccessToken?: string;
  cpRefreshToken?: string;
  user?: Record<string, unknown>;
  organizations?: unknown;
  access?: unknown;
  expiresAt?: string;
};

function applyLoginCookies(res: NextResponse, data: LoginUpstream): void {
  if (!data.accessToken) return;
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
}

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

  const upstream = await fetch(finApiUrl("/api/auth/login"), {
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
  const data = JSON.parse(text) as LoginUpstream;
  if (!data.accessToken) {
    return NextResponse.json({ error: "No access token" }, { status: 502 });
  }

  const jwtUser = sessionUserFromAccessToken(data.accessToken);
  const user =
    jwtUser ??
    (data.user && typeof data.user === "object"
      ? {
          id: String(data.user.id ?? data.user.userId ?? ""),
          email: String(data.user.email ?? ""),
          organizationId:
            typeof data.user.organizationId === "string"
              ? data.user.organizationId
              : null,
          role:
            typeof data.user.role === "string" ? data.user.role : null,
          isSuperAdmin: data.user.isSuperAdmin === true,
          isOwner: data.user.isOwner === true,
          permissions: Array.isArray(data.user.permissions)
            ? data.user.permissions.map(String)
            : [],
        }
      : null);

  const {
    accessToken: _a,
    refreshToken: _r,
    cpAccessToken: _cpa,
    cpRefreshToken: _cpr,
    ...publicBody
  } = data;

  const res = NextResponse.json({
    authenticated: true,
    user,
    organizations: publicBody.organizations ?? [],
    access: publicBody.access ?? null,
    expiresAt: publicBody.expiresAt ?? null,
  });
  applyLoginCookies(res, data);
  return res;
}