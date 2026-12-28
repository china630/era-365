/** @jest-environment node */
import { NextRequest } from "next/server";

const upstreamFetch = jest.fn();

jest.mock("@/lib/sat-bff-server", () => ({
  satNestApiUrl: (path: string) => `http://nest.test${path}`,
}));

jest.mock("@era/satellite-kit", () => ({
  wantsStaffLoginTokenInBody: (headers: Headers) =>
    headers.get("x-era-standalone-auth") === "1",
  parseSatelliteStaffCookiesFromUpstreamHeaders: () => ({
    accessToken: "cookie-access",
    refreshToken: "cookie-refresh",
  }),
  sessionUserFromSatelliteAccessToken: () => ({
    id: "u1",
    email: "",
    organizationId: "org-1",
    role: "MANAGER",
    login: "mgr",
    fullName: "Manager",
    isOwner: false,
    permissions: ["api:tickets.open"],
  }),
  satelliteStaffAccessCookieName: () => "era_fb_session",
  satelliteStaffRefreshCookieName: () => "era_fb_refresh",
  satelliteStaffAccessCookieOptions: () => ({ path: "/" }),
  satelliteStaffRefreshCookieOptions: () => ({ path: "/" }),
}));

global.fetch = upstreamFetch as unknown as typeof fetch;

import { POST as loginPost } from "../app/api/auth/login/route";

describe("F&B BFF POST /api/auth/login standalone", () => {
  beforeEach(() => {
    upstreamFetch.mockReset();
    upstreamFetch.mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "set-cookie": "era_fb_session=cookie-access" }),
      text: async () =>
        JSON.stringify({
          user: { login: "mgr", fullName: "Manager", permissions: ["api:tickets.open"] },
          token: "nest-body-token",
        }),
    });
  });

  it("forwards standalone hint upstream and returns token in JSON", async () => {
    const req = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Era-Standalone-Auth": "1",
      },
      body: JSON.stringify({ login: "mgr", password: "secret", orgNo: "104221" }),
    });
    const res = await loginPost(req);
    const body = (await res.json()) as {
      authenticated?: boolean;
      token?: string;
      user?: { login?: string };
    };
    expect(upstreamFetch).toHaveBeenCalledWith(
      "http://nest.test/api/auth/login",
      expect.objectContaining({
        headers: expect.objectContaining({ "X-Era-Standalone-Auth": "1" }),
      }),
    );
    expect(body.authenticated).toBe(true);
    expect(body.token).toBe("nest-body-token");
    expect(body.user?.login).toBe("mgr");
  });
});