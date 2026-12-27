import { NextRequest, NextResponse } from "next/server";
import { describeLoginHostBinding } from "@era/satellite-kit";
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
import { parseFinStaffCookiesFromUpstreamHeaders } from "../../../../lib/fin-bff-upstream-cookies";

type LoginUpstream = {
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
    res.cookies.set(FIN_REFRESH_COOKIE, tokens.refreshToken, finRefreshCookieOptions());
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

export async function GET(req: NextRequest) {
  return NextResponse.json(describeLoginHostBinding(req));
}

export async function POST(req: NextRequest) {
  let body: {
    email?: string;
    identifier?: string;
    login?: string;
    password?: string;
    organizationId?: string;
    orgNo?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const identifier = (body.identifier ?? body.login ?? body.email ?? "").trim();
  const password = body.password ?? "";
  const orgNo = body.orgNo?.trim();
  if (!identifier || !password) {
    return NextResponse.json({ error: "Missing credentials" }, { status: 400 });
  }

  const upstream = await fetch(finApiUrl("/api/auth/login"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      identifier,
      login: body.login?.trim() || undefined,
      ...(body.email?.trim() ? { email: body.email.trim() } : {}),
      password,
      organizationId: body.organizationId,
      orgNo: orgNo || undefined,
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
  const cookies = parseFinStaffCookiesFromUpstreamHeaders(upstream.headers);
  if (!cookies.accessToken) {
    return NextResponse.json({ error: "No access token" }, { status: 502 });
  }

  const jwtUser = sessionUserFromAccessToken(cookies.accessToken);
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

  const res = NextResponse.json({
    authenticated: true,
    user,
    organizations: data.organizations ?? [],
    access: data.access ?? null,
    expiresAt: data.expiresAt ?? null,
  });
  applyLoginCookies(res, {
    accessToken: cookies.accessToken,
    refreshToken: cookies.refreshToken,
    cpAccessToken: cookies.cpAccessToken,
    cpRefreshToken: cookies.cpRefreshToken,
  });
  return res;
}