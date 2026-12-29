jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findFirst: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  },
}));

jest.mock("@/lib/session", () => ({
  getSatelliteSession: jest.fn(async () => null),
}));

jest.mock("@era/satellite-kit", () => {
  const { authenticateUnifiedIndustryStaffLogin } = jest.requireActual(
    "../../packages/satellite-kit/dist/auth/unified-industry-staff-login.js",
  ) as {
    authenticateUnifiedIndustryStaffLogin: (...args: unknown[]) => Promise<unknown>;
  };
  const { staffLoginFailureJsonBody } = jest.requireActual(
    "../../packages/satellite-kit/dist/auth/staff-login-validation.js",
  ) as {
    staffLoginFailureJsonBody: (input: { error: string; code?: string }) => Record<string, unknown>;
  };
  class IndustryModuleInactiveError extends Error {
    readonly status = 403;
    readonly moduleKey: string;
    constructor(moduleKey: string) {
      super(`Industry module not active: ${moduleKey}`);
      this.name = "IndustryModuleInactiveError";
      this.moduleKey = moduleKey;
    }
  }
  class SatelliteChannelDisabledError extends Error {
    readonly code = "CHANNEL_DISABLED";
    constructor(kind: string) {
      super(`Channel disabled: ${kind}`);
      this.name = "SatelliteChannelDisabledError";
    }
  }
  return {
    authenticateUnifiedIndustryStaffLogin,
    staffLoginFailureJsonBody,
    finishUnifiedStaffLoginCookies: jest.fn(
      async (input: { jsonBody: Record<string, unknown> }) => input.jsonBody,
    ),
    IndustryModuleInactiveError,
    SatelliteChannelDisabledError,
    describeStaffCredentialRouteError: jest.fn(() => null),
    executeSatelliteSsoExchange: jest.fn(),
    satelliteRuntimeConfig: () => ({ deploymentTopology: "ONPREM" }),
    authCookieName: () => "era_fb_session",
    isSatelliteUserLoginAllowed: () => true,
    describeLoginHostBinding: () => ({ hostBound: false }),
    signSatelliteSession: jest.fn(async () => "signed"),
    enterSatelliteTenant: jest.fn(),
    expressCookieReader: () => ({ get: () => undefined }),
    expressHeaderReader: () => ({ get: () => null }),
    runWithSatelliteTenant: async (_ctx: unknown, fn: () => Promise<unknown>) => fn(),
  };
});

import { AuthLoginController } from "../nest/native/controllers/auth_login";
import { describeRouteError } from "@/lib/api-utils";

type JsonRes = {
  statusCode: number;
  payload: unknown;
  headersSent: boolean;
  status: (code: number) => JsonRes;
  json: (data: unknown) => JsonRes;
  send: (data: unknown) => JsonRes;
  setHeader: () => JsonRes;
  cookie: () => JsonRes;
};

function jsonRes(): JsonRes {
  const res: JsonRes = {
    statusCode: 200,
    payload: undefined,
    headersSent: false,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(data: unknown) {
      this.payload = data;
      this.headersSent = true;
      return this;
    },
    send(data: unknown) {
      this.payload = data;
      this.headersSent = true;
      return this;
    },
    setHeader() {
      return this;
    },
    cookie() {
      return this;
    },
  };
  return res;
}

function loginReq(body: unknown) {
  const headers: Record<string, string> = {
    host: "fnb.example",
    "content-type": "application/json",
  };
  return {
    method: "POST",
    url: "/api/auth/login",
    originalUrl: "/api/auth/login",
    body,
    headers,
    get(name: string) {
      return headers[name.toLowerCase()];
    },
  };
}

async function postLogin(body: unknown) {
  const controller = new AuthLoginController();
  const res = jsonRes();
  await controller.post_0(loginReq(body) as never, res as never);
  return { status: res.statusCode, body: res.payload as { error?: string } };
}

describe("POST /api/auth/login validation", () => {
  it("returns 400 for an empty JSON object", async () => {
    const result = await postLogin({});
    expect(result.status).toBe(400);
    expect(result.status).not.toBe(500);
    expect(typeof result.body.error).toBe("string");
    expect(result.body.error?.length).toBeGreaterThan(0);
    expect((result.body as { code?: string }).code).toBe("STAFF_LOGIN_INVALID_BODY");
  });

  it("returns 400 when login or password is missing", async () => {
    await expect(postLogin({ login: "waiter" })).resolves.toMatchObject({ status: 400 });
    await expect(postLogin({ password: "secret" })).resolves.toMatchObject({ status: 400 });
  });

  it("returns 400 when login or password has the wrong type", async () => {
    await expect(postLogin({ login: 1, password: "secret", orgNo: "104221" })).resolves.toMatchObject({
      status: 400,
    });
    await expect(postLogin({ login: "waiter", password: ["x"], orgNo: "104221" })).resolves.toMatchObject({
      status: 400,
    });
  });

  it("keeps orgNo is required when credentials are present and the host is unbound", async () => {
    const result = await postLogin({ login: "waiter", password: "secret" });
    expect(result.status).toBe(400);
    expect(result.body.error).toBe("orgNo is required");
  });

  it("returns 400 for leftover organizationId on the login body", async () => {
    const result = await postLogin({
      login: "waiter",
      password: "secret",
      organizationId: "11111111-1111-4111-8111-111111111111",
    });
    expect(result.status).toBe(400);
    expect(result.body.error).toBe("Invalid organization code");
  });

  it("returns 401 for a well-formed body whose orgNo is unknown", async () => {
    const result = await postLogin({ login: "waiter", password: "secret", orgNo: "104221" });
    expect(result.status).toBe(401);
    expect(result.body.error).toBe("Invalid credentials");
  });

  it("maps a ZodError from the kit zod copy to HTTP 400", () => {
    const { z } = require("../../packages/satellite-kit/node_modules/zod") as typeof import("zod");
    let thrown: unknown;
    try {
      z.object({ login: z.string() }).parse({});
    } catch (err) {
      thrown = err;
    }
    const described = describeRouteError(thrown);
    expect(described.status).toBe(400);
    expect(typeof described.body.error).toBe("string");
  });
});
