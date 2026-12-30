/**
 * SHARED: after the first password login sets cookies, a second login must not
 * hit Prisma without request-scoped tenant (regression for prod 500
 * "Satellite organizationId is not bound").
 */
const ORG_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CP_USER_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

let sessionReadCount = 0;

jest.mock("@/lib/api-utils", () => {
  const actual = jest.requireActual("@/lib/api-utils") as typeof import("@/lib/api-utils");
  return {
    ...actual,
    getSatelliteSession: jest.fn(async (explicit?: { cookies?: unknown; headers?: unknown }) => {
      sessionReadCount += 1;
      if (sessionReadCount === 1) return null;
      return {
        sub: CP_USER_ID,
        organizationId: ORG_ID,
        login: "cashier-1",
        role: "CASHIER",
        permissions: [],
      };
    }),
  };
});

jest.mock("@era/satellite-kit", () => {
  const tenancy = jest.requireActual(
    "../../packages/satellite-kit/src/tenancy/satellite-tenant-context",
  ) as typeof import("../../packages/satellite-kit/src/tenancy/satellite-tenant-context");
  const orgBind = jest.requireActual(
    "../../packages/satellite-kit/src/tenancy/organization-bind-runtime",
  ) as typeof import("../../packages/satellite-kit/src/tenancy/organization-bind-runtime");
  return {
    ...tenancy,
    clearProcessOrganizationBind: orgBind.clearProcessOrganizationBind,
    authenticateUnifiedIndustryStaffLogin: jest.fn(async () => ({
      ok: true as const,
      organizationId: ORG_ID,
      orchestratorUserId: CP_USER_ID,
      sessionVersion: 1,
      user: { id: USER_ID },
    })),
    finishUnifiedStaffLoginCookies: jest.fn(
      async (input: { jsonBody: Record<string, unknown> }) => input.jsonBody,
    ),
    describeLoginHostBinding: () => ({ hostBound: false }),
    satelliteRuntimeConfig: () => ({ deploymentTopology: "SHARED" }),
    expressCookieReader: () => ({ get: () => undefined }),
    expressHeaderReader: () => ({ get: () => null }),
  };
});

jest.mock("@/lib/auth/ensure-system-retail-roles", () => ({
  ensureSystemRoles: jest.fn(async () => undefined),
}));

jest.mock("@/lib/retail-auth.service", () => ({
  getUserWithRoleById: jest.fn(async () => ({
    id: USER_ID,
    login: "cashier-1",
    email: null,
    fullName: "Cashier One",
    role: { code: "CASHIER" },
  })),
  recordStaffLogin: jest.fn(async () => undefined),
}));

jest.mock("@/lib/auth/retail-permission.service", () => ({
  grantsForUser: () => ["pos:sell"],
}));

import { clearProcessOrganizationBind } from "../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import { resolveSatelliteTenantOrgId } from "@era/satellite-kit";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-retail-roles";
import { AuthLoginController } from "../nest/native/controllers/auth_login";

type JsonRes = {
  statusCode: number;
  payload: unknown;
  headersSent: boolean;
  status: (code: number) => JsonRes;
  json: (data: unknown) => JsonRes;
  cookie: () => JsonRes;
  setHeader: () => JsonRes;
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
    cookie() {
      return this;
    },
    setHeader() {
      return this;
    },
  };
  return res;
}

function loginReq(body: unknown) {
  const headers: Record<string, string> = {
    host: "retail.example",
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
  return { status: res.statusCode, body: res.payload as { error?: string; user?: unknown } };
}

describe("POST /api/auth/login repeated (SHARED)", () => {
  beforeEach(() => {
    clearProcessOrganizationBind();
    sessionReadCount = 0;
    jest.clearAllMocks();
    (ensureSystemRoles as jest.Mock).mockImplementation(async () => {
      if (!resolveSatelliteTenantOrgId()) {
        throw new Error("Satellite organizationId is not bound");
      }
    });
  });

  it("binds tenant for post-auth Prisma on first and second login after restart", async () => {
    const creds = { login: "cashier-1", password: "secret", orgNo: "104221" };

    const first = await postLogin(creds);
    expect(first.status).toBe(200);
    expect(first.body.user).toBeDefined();
    expect(ensureSystemRoles).toHaveBeenCalledTimes(1);

    const second = await postLogin(creds);
    expect(second.status).toBe(200);
    expect(second.body.error).toBeUndefined();
    expect(ensureSystemRoles).toHaveBeenCalledTimes(2);
  });
});