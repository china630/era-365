/**
 * SHARED: CP materialize must bind tenant from S2S body (ADR §1.1), not process bind.
 */
import type { Response } from "express";
import { clearProcessOrganizationBind } from "@era/satellite-kit/tenancy/organization-bind-runtime";
import { setRuntimeOrganizationId } from "@era/satellite-kit/tenancy/organization-bind-core";
import { runWithSatelliteTenant } from "@era/satellite-kit/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import { InternalV1CommercialOutletsUpsertController } from "../../nest/native/controllers/internal_v1_commercial-outlets_upsert";

jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    assertEnvServiceToken: () => ({ ok: true as const }),
  };
});

const ORG = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const STALE_ORG = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

function mockRes(): Response & { statusCode: number; jsonBody: unknown } {
  const state = { statusCode: 200, jsonBody: null as unknown };
  return {
    get statusCode() {
      return state.statusCode;
    },
    get jsonBody() {
      return state.jsonBody;
    },
    status(code: number) {
      state.statusCode = code;
      return this as Response;
    },
    json(body: unknown) {
      state.jsonBody = body;
      return this as Response;
    },
    headersSent: false,
  } as Response & { statusCode: number; jsonBody: unknown };
}

describe("commercial-outlets upsert SHARED tenant", () => {
  const controller = new InternalV1CommercialOutletsUpsertController();

  beforeAll(() => {
    clearProcessOrganizationBind();
    setRuntimeOrganizationId(STALE_ORG);
  });

  afterAll(async () => {
    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      await prisma.outlet.deleteMany({
        where: { organizationId: ORG, code: { in: ["NAFTANI", "DISKO"] } },
      });
    });
  });

  it("materializes FNB-NAFTANI when process bind is stale and x-era-organization-id matches body", async () => {
    const httpRes = mockRes();
    const headers: Record<string, string> = {
      authorization: "Bearer integration-test-token",
      "x-era-organization-id": ORG,
      "x-service-token": "integration-test-token",
    };
    const httpReq = {
      body: {
        organizationId: ORG,
        code: "FNB-NAFTANI",
        name: "Naftani",
        status: "ACTIVE",
      },
      headers,
      get(name: string) {
        return headers[name.toLowerCase()];
      },
    };

    await controller.post(httpReq as never, httpRes);

    expect(httpRes.statusCode).toBe(200);
    expect(httpRes.jsonBody).toEqual(
      expect.objectContaining({ code: "NAFTANI", active: true }),
    );

    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      const row = await prisma.outlet.findFirst({
        where: { organizationId: ORG, code: "NAFTANI" },
      });
      expect(row?.commercialRegistryCode).toBe("FNB-NAFTANI");
      expect(row?.name).toBe("Naftani");
    });
  });
});