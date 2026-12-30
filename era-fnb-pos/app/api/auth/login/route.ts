import { NextRequest, NextResponse } from "next/server";
import {
  describeLoginHostBinding,
  parseSatelliteStaffCookiesFromUpstreamHeaders,
  wantsStaffLoginTokenInBody,
} from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import {
  satelliteStaffAccessCookieOptions,
  satelliteStaffRefreshCookieOptions,
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
  sessionUserFromSatelliteAccessToken,
} from "@era/satellite-kit";
import { satNestApiUrl } from "@/lib/sat-bff-server";

export async function GET(req: NextRequest) {
  const upstream = await fetch(satNestApiUrl("/api/auth/login"), {
    method: "GET",
    headers: { cookie: req.headers.get("cookie") ?? "" },
  });
  const text = await upstream.text();
  if (upstream.ok) {
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": "application/json" },
    });
  }
  return NextResponse.json(describeLoginHostBinding(req));
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const upstreamHeaders: Record<string, string> = { "Content-Type": "application/json" };
  const standaloneClient = wantsStaffLoginTokenInBody(req.headers, body);
  if (standaloneClient) {
    upstreamHeaders["X-Era-Standalone-Auth"] = "1";
  }
  const upstream = await fetch(satNestApiUrl("/api/auth/login"), {
    method: "POST",
    headers: upstreamHeaders,
    body: JSON.stringify(body),
  });
  const text = await upstream.text();
  if (!upstream.ok) {
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": "application/json" },
    });
  }
  const data = JSON.parse(text) as Record<string, unknown>;
  const cookies = parseSatelliteStaffCookiesFromUpstreamHeaders(
    upstream.headers,
    SAT_STAFF_SERVICE,
  );
  if (!cookies.accessToken) {
    return NextResponse.json({ error: "No access token" }, { status: 502 });
  }
  const user =
    sessionUserFromSatelliteAccessToken(cookies.accessToken) ??
    (data.user && typeof data.user === "object"
      ? {
          id: String((data.user as Record<string, unknown>).id ?? ""),
          email: String((data.user as Record<string, unknown>).email ?? ""),
          organizationId:
            typeof (data.user as Record<string, unknown>).organizationId === "string"
              ? ((data.user as Record<string, unknown>).organizationId as string)
              : null,
          role:
            typeof (data.user as Record<string, unknown>).role === "string"
              ? ((data.user as Record<string, unknown>).role as string)
              : null,
          login: null,
          fullName: null,
          isOwner: false,
          permissions: [],
        }
      : null);
  const token =
    typeof data.token === "string"
      ? data.token
      : typeof data.accessToken === "string"
        ? data.accessToken
        : cookies.accessToken;
  const redacted = {
    ...data,
    token: undefined,
    accessToken: undefined,
    refreshToken: undefined,
  };
  const res = NextResponse.json(
    standaloneClient
      ? {
          authenticated: true,
          user,
          token,
          data: { ...redacted, token },
        }
      : {
          authenticated: true,
          user,
          data: redacted,
        },
  );
  const accessName = satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  const refreshName = satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);
  res.cookies.set(accessName, cookies.accessToken, satelliteStaffAccessCookieOptions(SAT_STAFF_SERVICE));
  if (cookies.refreshToken) {
    res.cookies.set(
      refreshName,
      cookies.refreshToken,
      satelliteStaffRefreshCookieOptions(SAT_STAFF_SERVICE),
    );
  }
  return res;
}
