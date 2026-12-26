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
} from "../../../../../lib/fin-bff-cookies";
import { sessionUserFromAccessToken } from "../../../../../lib/fin-bff-jwt";
import { finApiUrl } from "../../../../../lib/fin-bff-server";
import { parseFinStaffCookiesFromUpstreamHeaders } from "../../../../../lib/fin-bff-upstream-cookies";

type SsoUpstreamBody = {
  user?: Record<string, unknown>;
  organizations?: unknown;
  access?: unknown;
  expiresAt?: string;
};

function applyLoginCookies(
  res: NextResponse,
  tokens: {
    accessToken: string;
    refreshToken?: string;
    cpAccessToken?: string;
    cpRefreshToken?: string;
  },
): void {
  res.cookies.set(FIN_ACCESS_COOKIE, tokens.accessToken, finAccessCookieOptions());
  if (tokens.refreshToken) {
    res.cookies.set(
      FIN_REFRESH_COOKIE,
      tokens.refreshToken,
      finRefreshCookieOptions(),
    );
  }
  if (tokens.cpAccessToken) {
    res.cookies.set(
      FIN_CP_ACCESS_COOKIE,
      tokens.cpAccessToken,
      finCpAccessCookieOptions(),
    );
  }
  if (tokens.cpRefreshToken) {
    res.cookies.set(
      FIN_CP_REFRESH_COOKIE,
      tokens.cpRefreshToken,
      finCpRefreshCookieOptions(),
    );
  }
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const upstream = await fetch(finApiUrl("/api/auth/sso/exchange"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await upstream.text();
  if (!upstream.ok) {
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": "application/json" },
    });
  }

  const cookies = parseFinStaffCookiesFromUpstreamHeaders(upstream.headers);
  if (!cookies.accessToken) {
    return NextResponse.json({ error: "No access token" }, { status: 502 });
  }

  const publicBody = (text ? JSON.parse(text) : {}) as SsoUpstreamBody;
  const jwtUser = sessionUserFromAccessToken(cookies.accessToken);
  const user =
    jwtUser ??
    (publicBody.user && typeof publicBody.user === "object"
      ? {
          id: String(publicBody.user.id ?? publicBody.user.userId ?? ""),
          email: String(publicBody.user.email ?? ""),
          organizationId:
            typeof publicBody.user.organizationId === "string"
              ? publicBody.user.organizationId
              : null,
          role:
            typeof publicBody.user.role === "string"
              ? publicBody.user.role
              : null,
          isSuperAdmin: publicBody.user.isSuperAdmin === true,
          isOwner: publicBody.user.isOwner === true,
          permissions: Array.isArray(publicBody.user.permissions)
            ? publicBody.user.permissions.map(String)
            : [],
        }
      : null);

  const res = NextResponse.json({
    authenticated: true,
    user,
    organizations: publicBody.organizations ?? [],
    access: publicBody.access ?? null,
    expiresAt: publicBody.expiresAt ?? null,
  });
  applyLoginCookies(res, {
    accessToken: cookies.accessToken,
    refreshToken: cookies.refreshToken,
    cpAccessToken: cookies.cpAccessToken,
    cpRefreshToken: cookies.cpRefreshToken,
  });
  return res;
}