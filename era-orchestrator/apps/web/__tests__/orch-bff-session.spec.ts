/** @jest-environment node */

import { NextRequest } from "next/server";
import { POST as loginPost } from "../app/api/auth/login/route";
import { POST as refreshPost } from "../app/api/auth/refresh/route";
import { GET as sessionGet } from "../app/api/auth/session/route";
import { POST as switchOrgPost } from "../app/api/auth/switch-organization/route";
import { GET as cpGet, POST as cpPost } from "../app/api/cp/[...path]/route";
import {
  ORCH_ACCESS_COOKIE,
  ORCH_REFRESH_COOKIE,
} from "../lib/orch-bff-cookies";
import { resolvePublicCpProxyPath } from "../lib/orch-cp-proxy";

const mockCookieJar = new Map<string, string>();

jest.mock("next/headers", () => ({
  cookies: jest.fn(async () => ({
    get: (name: string) => {
      const value = mockCookieJar.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
  })),
}));

jest.mock("../lib/orch-bff-refresh-upstream", () => {
  const actual = jest.requireActual("../lib/orch-bff-refresh-upstream");
  return {
    ...actual,
    refreshOrchestratorTokensFromCookies: jest.fn(),
  };
});

import { refreshOrchestratorTokensFromCookies } from "../lib/orch-bff-refresh-upstream";

const UPSTREAM = "http://orch-upstream.test";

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

beforeEach(() => {
  process.env.ORCH_API_URL = UPSTREAM;
  mockCookieJar.clear();
  jest.restoreAllMocks();
  (refreshOrchestratorTokensFromCookies as jest.Mock).mockReset();
});

describe("orchestrator BFF session", () => {
  it("login JSON never exposes tokens; sets httpOnly cookies", async () => {
    const access = fakeAccessJwt();
    const refresh = fakeRefreshJwt();
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          accessToken: access,
          refreshToken: refresh,
          user: { id: "user-1", email: "u@example.com" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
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
    expect(json.authenticated).toBe(true);
    expect(json.user).toBeTruthy();

    const accessCookie = res.cookies.get(ORCH_ACCESS_COOKIE);
    expect(accessCookie?.value).toBe(access);
    expect(accessCookie?.httpOnly).toBe(true);
    const refreshCookie = res.cookies.get(ORCH_REFRESH_COOKIE);
    expect(refreshCookie?.value).toBe(refresh);
    expect(refreshCookie?.httpOnly).toBe(true);
  });

  it("refresh and session responses omit tokens", async () => {
    const access = fakeAccessJwt();
    const refresh = fakeRefreshJwt();
    (refreshOrchestratorTokensFromCookies as jest.Mock).mockResolvedValue({
      ok: true,
      accessToken: access,
      refreshToken: refresh,
    });

    const refreshRes = await refreshPost();
    const refreshJson = (await refreshRes.json()) as Record<string, unknown>;
    expect(refreshJson.accessToken).toBeUndefined();
    expect(refreshJson.refreshToken).toBeUndefined();
    expect(refreshJson.authenticated).toBe(true);

    mockCookieJar.set(ORCH_ACCESS_COOKIE, access);
    mockCookieJar.set(ORCH_REFRESH_COOKIE, refresh);
    const sessionRes = await sessionGet();
    const sessionJson = (await sessionRes.json()) as Record<string, unknown>;
    expect(sessionJson.accessToken).toBeUndefined();
    expect(sessionJson.refreshToken).toBeUndefined();
    expect(sessionJson.authenticated).toBe(true);
  });

  it("switch-organization strips tokens from JSON", async () => {
    const oldAccess = fakeAccessJwt();
    const newAccess = fakeAccessJwt();
    const newRefresh = fakeRefreshJwt(2);
    jest.spyOn(global, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          accessToken: newAccess,
          refreshToken: newRefresh,
          claims: { sub: "user-1", email: "u@example.com", organizationId: "org-2" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    mockCookieJar.set(ORCH_ACCESS_COOKIE, oldAccess);
    const req = new NextRequest("http://localhost/api/auth/switch-organization", {
      method: "POST",
      body: JSON.stringify({ organizationId: "org-2" }),
      headers: { "Content-Type": "application/json" },
    });
    const res = await switchOrgPost(req);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.accessToken).toBeUndefined();
    expect(json.refreshToken).toBeUndefined();
    expect(res.cookies.get(ORCH_ACCESS_COOKIE)?.value).toBe(newAccess);
  });

  it("rejects internal and traversal CP proxy paths", async () => {
    expect(resolvePublicCpProxyPath(["internal", "v1", "auth"])).toBeNull();
    expect(resolvePublicCpProxyPath(["v1", "..", "internal"])).toBeNull();
    expect(resolvePublicCpProxyPath(["v1", "public", "ok"])).toBe("/v1/public/ok");

    const req = new NextRequest("http://localhost/api/cp/internal/v1/auth/x", {
      method: "GET",
    });
    const res = await cpGet(req, { params: Promise.resolve({ path: ["internal", "v1", "auth", "x"] }) });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });

  it("CP proxy strips cookie and x-service-token upstream; forwards Authorization", async () => {
    const access = fakeAccessJwt();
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

    mockCookieJar.set(ORCH_ACCESS_COOKIE, access);
    const req = new NextRequest("http://localhost/api/cp/v1/me", {
      method: "POST",
      headers: {
        Cookie: "era_orchestrator_session=should-not-forward",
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
    expect(upstreamUrl).toContain("/v1/me");
    const init = upstreamCall![1] as RequestInit;
    const headers = new Headers(init.headers);
    expect(headers.get("cookie")).toBeNull();
    expect(headers.get("x-service-token")).toBeNull();
    expect(headers.get("host")).toBeNull();
    expect(headers.get("authorization")).toBe(`Bearer ${access}`);
  });
});