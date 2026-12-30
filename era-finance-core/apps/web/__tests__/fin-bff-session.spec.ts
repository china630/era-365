/** @jest-environment node */

import { NextRequest } from "next/server";
import { POST as loginPost } from "../app/api/auth/login/route";
import { POST as refreshPost } from "../app/api/auth/refresh/route";
import { GET as sessionGet } from "../app/api/auth/session/route";
import { POST as switchOrgPost } from "../app/api/auth/switch-organization/route";
import { GET as cpGet, POST as cpPost } from "../app/cp/[...path]/route";
import {
  FIN_ACCESS_COOKIE,
  FIN_CP_ACCESS_COOKIE,
  FIN_REFRESH_COOKIE,
} from "../lib/fin-bff-cookies";
import { resolvePublicCpProxyPath } from "../lib/fin-cp-proxy";

const mockCookieJar = new Map<string, string>();

jest.mock("next/headers", () => ({
  cookies: jest.fn(async () => ({
    get: (name: string) => {
      const value = mockCookieJar.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
  })),
}));

jest.mock("../lib/fin-bff-refresh-upstream", () => {
  const actual = jest.requireActual("../lib/fin-bff-refresh-upstream");
  return {
    ...actual,
    refreshFinanceTokensFromCookies: jest.fn(),
  };
});

import { refreshFinanceTokensFromCookies } from "../lib/fin-bff-refresh-upstream";

const UPSTREAM = "http://finance-api.test";
const CP_UPSTREAM = "http://cp.test";

function b64urlJson(obj: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

function fakeAccessJwt(exp?: number): string {
  const payload = {
    sub: "user-1",
    email: "u@example.com",
    organizationId: "org-1",
    role: "OWNER",
    exp: exp ?? Math.floor(Date.now() / 1000) + 3600,
  };
  return `hdr.${b64urlJson(payload)}.sig`;
}

function fakeRefreshJwt(sessionVersion = 1): string {
  const payload = {
    sub: "user-1",
    sessionVersion,
    exp: Math.floor(Date.now() / 1000) + 86400,
  };
  return `hdr.${b64urlJson(payload)}.sig`;
}

function upstreamAuthHeaders(tokens: {
  accessToken: string;
  refreshToken?: string;
  cpAccessToken?: string;
  cpRefreshToken?: string;
}): Headers {
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.append(
    "set-cookie",
    `${FIN_ACCESS_COOKIE}=${tokens.accessToken}; Path=/; HttpOnly`,
  );
  if (tokens.refreshToken) {
    headers.append(
      "set-cookie",
      `${FIN_REFRESH_COOKIE}=${tokens.refreshToken}; Path=/; HttpOnly`,
    );
  }
  if (tokens.cpAccessToken) {
    headers.append(
      "set-cookie",
      `${FIN_CP_ACCESS_COOKIE}=${tokens.cpAccessToken}; Path=/; HttpOnly`,
    );
  }
  return headers;
}

beforeEach(() => {
  process.env.FINANCE_API_URL = UPSTREAM;
  process.env.CONTROL_PLANE_URL = CP_UPSTREAM;
  mockCookieJar.clear();
  jest.restoreAllMocks();
  (refreshFinanceTokensFromCookies as jest.Mock).mockReset();
});

describe("finance BFF session", () => {
  it("login JSON never exposes tokens; sets httpOnly cookies", async () => {
    const access = fakeAccessJwt();
    const refresh = fakeRefreshJwt();
    const cpAccess = fakeAccessJwt();
    const cpRefresh = fakeRefreshJwt(2);
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: { id: "user-1", email: "u@example.com" },
          organizations: [],
        }),
        {
          status: 200,
          headers: upstreamAuthHeaders({
            accessToken: access,
            refreshToken: refresh,
            cpAccessToken: cpAccess,
            cpRefreshToken: cpRefresh,
          }),
        },
      ),
    );

    const req = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "u@example.com", password: "secret" }),
      headers: { "Content-Type": "application/json" },
    });
    const res = await loginPost(req);
    expect(fetchMock).toHaveBeenCalled();
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.accessToken).toBeUndefined();
    expect(json.refreshToken).toBeUndefined();
    expect(json.cpAccessToken).toBeUndefined();
    expect(json.cpRefreshToken).toBeUndefined();
    expect(json.authenticated).toBe(true);
    expect(json.user).toBeTruthy();

    const accessCookie = res.cookies.get(FIN_ACCESS_COOKIE);
    expect(accessCookie?.value).toBe(access);
    expect(accessCookie?.httpOnly).toBe(true);
    const refreshCookie = res.cookies.get(FIN_REFRESH_COOKIE);
    expect(refreshCookie?.value).toBe(refresh);
    expect(refreshCookie?.httpOnly).toBe(true);
    expect(res.cookies.get(FIN_CP_ACCESS_COOKIE)?.value).toBe(cpAccess);
  });

  it("session treats expired access JWT as unauthenticated and uses refresh", async () => {
    const expired = fakeAccessJwt(Math.floor(Date.now() / 1000) - 60);
    const fresh = fakeAccessJwt();
    (refreshFinanceTokensFromCookies as jest.Mock).mockResolvedValue({
      ok: true,
      accessToken: fresh,
      refreshToken: fakeRefreshJwt(),
    });
    mockCookieJar.set(FIN_ACCESS_COOKIE, expired);
    mockCookieJar.set(FIN_REFRESH_COOKIE, fakeRefreshJwt());
    const sessionRes = await sessionGet();
    expect(refreshFinanceTokensFromCookies).toHaveBeenCalled();
    const sessionJson = (await sessionRes.json()) as Record<string, unknown>;
    expect(sessionJson.authenticated).toBe(true);
  });

  it("refresh and session responses omit tokens", async () => {
    const access = fakeAccessJwt();
    const refresh = fakeRefreshJwt();
    (refreshFinanceTokensFromCookies as jest.Mock).mockResolvedValue({
      ok: true,
      accessToken: access,
      refreshToken: refresh,
    });

    const refreshRes = await refreshPost();
    const refreshJson = (await refreshRes.json()) as Record<string, unknown>;
    expect(refreshJson.accessToken).toBeUndefined();
    expect(refreshJson.refreshToken).toBeUndefined();
    expect(refreshJson.authenticated).toBe(true);

    mockCookieJar.set(FIN_ACCESS_COOKIE, access);
    mockCookieJar.set(FIN_REFRESH_COOKIE, refresh);
    const sessionRes = await sessionGet();
    const sessionJson = (await sessionRes.json()) as Record<string, unknown>;
    expect(sessionJson.accessToken).toBeUndefined();
    expect(sessionJson.refreshToken).toBeUndefined();
    expect(sessionJson.authenticated).toBe(true);
  });

  it("refresh returns 503 without clearing cookies when revocation store is down", async () => {
    mockCookieJar.set(FIN_ACCESS_COOKIE, fakeAccessJwt());
    mockCookieJar.set(FIN_REFRESH_COOKIE, fakeRefreshJwt());
    (refreshFinanceTokensFromCookies as jest.Mock).mockResolvedValue({
      ok: false,
      status: 503,
    });
    const refreshRes = await refreshPost();
    expect(refreshRes.status).toBe(503);
    expect(mockCookieJar.has(FIN_ACCESS_COOKIE)).toBe(true);
    expect(mockCookieJar.has(FIN_REFRESH_COOKIE)).toBe(true);
  });

  it("switch-organization strips tokens from JSON", async () => {
    const oldAccess = fakeAccessJwt();
    const newAccess = fakeAccessJwt();
    const newRefresh = fakeRefreshJwt(2);
    jest.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: { id: "user-1", email: "u@example.com", organizationId: "org-2" },
          organizations: [],
        }),
        {
          status: 200,
          headers: upstreamAuthHeaders({
            accessToken: newAccess,
            refreshToken: newRefresh,
          }),
        },
      ),
    );

    mockCookieJar.set(FIN_ACCESS_COOKIE, oldAccess);
    const req = new NextRequest("http://localhost/api/auth/switch-organization", {
      method: "POST",
      body: JSON.stringify({ organizationId: "org-2" }),
      headers: { "Content-Type": "application/json" },
    });
    const res = await switchOrgPost(req);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.accessToken).toBeUndefined();
    expect(json.refreshToken).toBeUndefined();
    expect(res.cookies.get(FIN_ACCESS_COOKIE)?.value).toBe(newAccess);
  });

  it("rejects internal and traversal CP proxy paths", async () => {
    expect(resolvePublicCpProxyPath(["internal", "v1", "auth"])).toBeNull();
    expect(resolvePublicCpProxyPath(["v1", "..", "internal"])).toBeNull();
    expect(resolvePublicCpProxyPath(["v1", "public", "ok"])).toBe("/v1/public/ok");

    const req = new NextRequest("http://localhost/cp/internal/v1/auth/x", {
      method: "GET",
    });
    const res = await cpGet(req, {
      params: Promise.resolve({ path: ["internal", "v1", "auth", "x"] }),
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });

  it("CP proxy strips set-cookie; forwards CP bearer, not browser cookies", async () => {
    const cpAccess = fakeAccessJwt();
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "set-cookie": "evil=1",
          connection: "close",
        },
      }),
    );

    mockCookieJar.set(FIN_CP_ACCESS_COOKIE, cpAccess);
    const req = new NextRequest("http://localhost/cp/v1/me", {
      method: "POST",
      headers: {
        Cookie: "era_finance_session=should-not-forward",
        "x-service-token": "svc-secret",
        host: "localhost",
        "content-type": "application/json",
      },
      body: "{}",
    });
    const res = await cpPost(req, {
      params: Promise.resolve({ path: ["v1", "me"] }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toBeNull();

    const upstreamCall = fetchMock.mock.calls[0];
    expect(upstreamCall).toBeDefined();
    const upstreamUrl = String(upstreamCall![0]);
    expect(upstreamUrl).toMatch(/\/v1\/me$/);
    const init = upstreamCall![1] as RequestInit;
    const headers = new Headers(init.headers);
    expect(headers.get("cookie")).toBeNull();
    expect(headers.get("x-service-token")).toBeNull();
    expect(headers.get("host")).toBeNull();
    expect(headers.get("authorization")).toBe(`Bearer ${cpAccess}`);
  });
});