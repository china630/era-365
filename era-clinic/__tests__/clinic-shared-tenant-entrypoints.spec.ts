/**
 * Nest entry-point tenant behaviour (unit; not pulled into Next typecheck).
 */
import { HttpException } from "@nestjs/common";
import type { Request } from "express";

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

jest.mock("@/lib/cron-organization-ids", () => ({
  fetchClinicPoolOrganizationIds: jest.fn(async () => [ORG_A, ORG_B]),
}));

let mockPoolIds = [ORG_A, ORG_B];
jest.mock("@/lib/procedure-compatibility.service", () => ({
  validateProcedureCompatibility: jest.fn(async () => []),
}));

jest.mock("@/domain/appointment/booking-availability.service", () => ({
  listBookingAvailability: jest.fn(async () => ({
    from: "2026-01-01",
    to: "2026-01-14",
    durationMinutes: 30,
    closedDays: [],
    slots: [],
  })),
}));

jest.mock("@/lib/resolve-clinic-pool-org", () => ({
  resolveClinicPoolOrganizationId: jest.fn(async (opts: { organizationId?: string | null }) => {
    const explicit = opts.organizationId?.trim();
    if (explicit) return explicit;
    if (mockPoolIds.length === 1) return mockPoolIds[0]!;
    const { HttpException } = jest.requireActual("@nestjs/common");
    throw new HttpException({ error: "organizationId required" }, 400);
  }),
}));

import { clearProcessOrganizationBind } from "../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "../../packages/satellite-kit/src/tenancy/runtime-config-memory";
jest.mock("@/lib/api-utils", () => {
  const actual = jest.requireActual("@/lib/api-utils");
  return {
    ...actual,
    loadClinicSessionUser: jest.fn(),
    enrichClinicStaffSession: jest.fn(async (s: unknown) => s),
    runWithBoundClinicSession: jest.fn((_s: unknown, fn: () => Promise<unknown>) => fn()),
    handleRouteError: jest.fn(),
  };
});

jest.mock("@era/satellite-kit/nest", () => ({
  SatelliteStaffSessionGuard: jest.fn().mockImplementation(() => ({
    canActivate: jest.fn().mockRejectedValue(new HttpException("Unauthorized", 401)),
  })),
  SATELLITE_STAFF_SESSION: Symbol("satelliteStaffSession"),
}));

import { InternalV1ProcedureValidateController } from "../nest/native/controllers/internal_v1_procedure-validate.controller";
import { BookingAvailabilityController } from "../nest/native/controllers/booking_availability.controller";
import { AdminAuditController } from "../nest/native/controllers/admin_audit.controller";
import { clearClinicPoolCacheForTests } from "@/lib/clinic-pool-tenant";

function mockReq(path: string, init: Partial<Request> = {}): Request {
  const headers: Record<string, string> = {};
  if (init.headers) {
    for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
      headers[k.toLowerCase()] = String(v);
    }
  }
  return {
    originalUrl: path,
    url: path,
    method: init.method ?? "GET",
    body: init.body,
    get(name: string) {
      return headers[name.toLowerCase()];
    },
    ...init,
  } as Request;
}

describe("clinic SHARED tenant Nest entrypoints", () => {
  beforeEach(() => {
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED" });
    clearProcessOrganizationBind();
    clearClinicPoolCacheForTests();
    const { fetchClinicPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchClinicPoolOrganizationIds.mockReset();
    fetchClinicPoolOrganizationIds.mockResolvedValue([ORG_A, ORG_B]);
    mockPoolIds = [ORG_A, ORG_B];
  });

  it("procedure-validate legacy body without org uses sole pool member", async () => {
    mockPoolIds = [ORG_A];
    clearClinicPoolCacheForTests();
    const prior = process.env.CLINIC_INTERNAL_SERVICE_TOKEN;
    process.env.CLINIC_INTERNAL_SERVICE_TOKEN = "test-internal-token";
    const ctrl = new InternalV1ProcedureValidateController();
    const result = await ctrl.post_0(
      mockReq("/api/internal/v1/procedure-validate", {
        method: "POST",
        headers: { authorization: "Bearer test-internal-token" },
        body: {
          procedureCode: "GP-LEG",
          startAt: new Date().toISOString(),
          endAt: new Date(Date.now() + 3600_000).toISOString(),
          existing: [],
        },
      }),
    );
    expect(result).toMatchObject({ ok: true, violations: [] });
    restoreToken(prior);
  });

  it("procedure-validate invalid body returns 400", async () => {
    const prior = process.env.CLINIC_INTERNAL_SERVICE_TOKEN;
    process.env.CLINIC_INTERNAL_SERVICE_TOKEN = "test-internal-token";
    const ctrl = new InternalV1ProcedureValidateController();
    await expect(
      ctrl.post_0(
        mockReq("/api/internal/v1/procedure-validate", {
          method: "POST",
          headers: { authorization: "Bearer test-internal-token" },
          body: { procedureCode: "" },
        }),
      ),
    ).rejects.toMatchObject({ status: 400 });
    restoreToken(prior);
  });

  it("public booking resolves tenant without query org when pool has one member", async () => {
    mockPoolIds = [ORG_A];
    clearClinicPoolCacheForTests();
    const prior = process.env.CLINIC_PUBLIC_BOOKING_ENABLED;
    process.env.CLINIC_PUBLIC_BOOKING_ENABLED = "true";
    const ctrl = new BookingAvailabilityController();
    const out = await ctrl.get_0(mockReq("/api/booking/availability?practitionerCode=GP-01"));
    expect(out).toMatchObject({ slots: expect.any(Array) });
    restoreBookingFlag(prior);
  });

  it("staff admin route returns 401 without session", async () => {
    const ctrl = new AdminAuditController();
    await expect(ctrl.get_0(mockReq("/api/admin/audit"))).rejects.toMatchObject({ status: 401 });
  });
});

function restoreToken(prior: string | undefined) {
  if (prior === undefined) delete process.env.CLINIC_INTERNAL_SERVICE_TOKEN;
  else process.env.CLINIC_INTERNAL_SERVICE_TOKEN = prior;
}

function restoreBookingFlag(prior: string | undefined) {
  if (prior === undefined) delete process.env.CLINIC_PUBLIC_BOOKING_ENABLED;
  else process.env.CLINIC_PUBLIC_BOOKING_ENABLED = prior;
}