import fs from "node:fs";
import path from "node:path";
import { UnauthorizedException } from "@nestjs/common";
import { HotelExceptionFilter } from "../../nest/native/filters/hotel-exception.filter";
import { ApiAccessGuard } from "../../nest/native/guards/api-access.guard";
import { hotelAuthKind } from "../../nest/native/public-api.manifest";

jest.mock("@/lib/services/internal-consumption.service", () => ({
  recordInternalConsumption: jest.fn(),
}));

import { recordInternalConsumption } from "@/lib/services/internal-consumption.service";
import { InternalV1ConsumptionController } from "../../nest/native/controllers/internal_v1_consumption";
import { IntegrationGlStatusController } from "../../nest/native/controllers/integration_gl-status";
import { IntegrationErpSimulateController } from "../../nest/native/controllers/integration_erp_simulate";
import { staffCookieHeader } from "./staff-cookie";

const ORG = "11111111-1111-4111-8111-111111111111";

const owner = {
  sub: "user-1",
  organizationId: ORG,
  login: "desk",
  email: "desk@example.test",
  role: "FRONT_DESK",
  permissions: [] as string[],
  isOwner: true,
};

const clerk = { ...owner, isOwner: false, permissions: [] as string[] };

const STAFF = new Set([
  "integration_erp_simulate.ts",
  "integration_master-data-sync.ts",
  "integration_mock-licensing.ts",
  "integration_outbound-log.ts",
  "integration_retry.ts",
  "integrations_door-lock_unlock.ts",
]);

function httpReq(init?: { body?: unknown; url?: string; authorization?: string; cookie?: string }) {
  const url = init?.url ?? "/api/internal/v1/consumption";
  const headers: Record<string, string> = {};
  if (init?.cookie) headers.cookie = init.cookie;
  if (init?.authorization) headers.authorization = init.authorization;
  return {
    body: init?.body,
    params: {},
    url,
    originalUrl: url,
    headers,
    get(name: string) {
      return headers[name.toLowerCase()];
    },
  };
}

async function asHttp(run: () => Promise<unknown>) {
  try {
    return { status: 200, body: await run() };
  } catch (err) {
    let status = 0;
    let body: unknown;
    const res = {
      headersSent: false,
      status(code: number) {
        status = code;
        return this;
      },
      json(data: unknown) {
        body = data;
        return this;
      },
    };
    new HotelExceptionFilter().catch(err, { switchToHttp: () => ({ getResponse: () => res }) } as never);
    return { status, body };
  }
}

function guardContext(init: { url: string; cookie?: string; serviceToken?: string }) {
  const headers: Record<string, string> = {};
  if (init.cookie) headers.cookie = init.cookie;
  if (init.serviceToken) headers["x-service-token"] = init.serviceToken;
  const req = {
    method: "POST",
    url: init.url,
    originalUrl: init.url,
    headers,
    get(name: string) {
      return headers[name.toLowerCase()];
    },
  };
  return { switchToHttp: () => ({ getRequest: () => req }) };
}

describe("native integration and internal controllers", () => {
  const controllerDir = path.join(__dirname, "../../nest/native/controllers");

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.SATELLITE_EVENT_SERVICE_TOKEN = "test-token";
  });

  it("keeps staff desks on the staff guard and internal routes off it", () => {
    expect(hotelAuthKind("/api/integration/erp/simulate")).toBe("staff");
    expect(hotelAuthKind("/api/integrations/door-lock/unlock")).toBe("staff");
    expect(hotelAuthKind("/api/internal/v1/consumption")).toBe("service-token");
    expect(hotelAuthKind("/api/internal/v1/business-date")).toBe("service-token");
    expect(hotelAuthKind("/api/integration/gl-status")).toBe("service-token");
    expect(hotelAuthKind("/api/internal/v1/workforce/roles")).toBe("bridge-secret");
    expect(hotelAuthKind("/api/integration/staff-provision")).toBe("bridge-secret");
    expect(hotelAuthKind("/api/integrations/channex/webhook")).toBe("webhook-secret");
    expect(hotelAuthKind("/api/integration/mock-receiver")).toBe("public");
    const files = fs
      .readdirSync(controllerDir)
      .filter((name) => /^(integration|integrations|internal)/.test(name) && name.endsWith(".ts"));
    expect(files).toHaveLength(33);
    for (const name of files) {
      const source = fs.readFileSync(path.join(controllerDir, name), "utf8");
      expect(source).not.toContain("Lifted from");
      expect(source).not.toContain('from "next/');
      expect(source).not.toContain("from 'next/");
      expect(source).not.toContain("sendRouteError");
      if (STAFF.has(name)) {
        expect(source).toContain("HotelStaffGuard");
        expect(source).toContain("withHotelTenant");
      } else {
        expect(source).not.toContain("HotelStaffGuard");
        expect(source).toContain("runWithStaffTenantIfPresent");
      }
    }
  });

  it("rejects a staff cookie on internal routes and still requires the service token", async () => {
    const guard = new ApiAccessGuard();
    expect(() =>
      guard.canActivate(
        guardContext({ url: "/api/internal/v1/consumption", cookie: staffCookieHeader() }) as never,
      ),
    ).toThrow(UnauthorizedException);
    expect(() =>
      guard.canActivate(
        guardContext({ url: "/api/integration/gl-status", cookie: staffCookieHeader() }) as never,
      ),
    ).toThrow(UnauthorizedException);
    expect(
      guard.canActivate(
        guardContext({ url: "/api/internal/v1/consumption", serviceToken: "present" }) as never,
      ),
    ).toBe(true);

    const missing = await asHttp(() =>
      new InternalV1ConsumptionController().post_0(httpReq({ body: {} }) as never),
    );
    expect(missing.status).toBe(401);
    expect(missing.body).toEqual({ error: "Service token rejected" });
    expect(recordInternalConsumption).not.toHaveBeenCalled();
  });

  it("rejects a bad service token and an empty gl-status body, and a clerk on the staff desk", async () => {
    const wrong = await asHttp(() =>
      new IntegrationGlStatusController().post_0(
        httpReq({ body: {}, url: "/api/integration/gl-status", authorization: "Bearer wrong" }) as never,
      ),
    );
    expect(wrong.status).toBe(401);
    expect(wrong.body).toEqual({ error: "Unauthorized" });

    const bad = await asHttp(() =>
      new IntegrationGlStatusController().post_0(
        httpReq({ body: {}, url: "/api/integration/gl-status", authorization: "Bearer test-token" }) as never,
      ),
    );
    expect(bad.status).toBe(400);

    const refused = await asHttp(() =>
      new IntegrationErpSimulateController().post_0(httpReq({ body: {}, url: "/api/integration/erp/simulate" }) as never, clerk as never),
    );
    expect(refused.status).toBe(403);
    expect(refused.body).toEqual({ error: "Forbidden: insufficient permissions" });
  });
});
