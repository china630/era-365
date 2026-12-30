/**
 * SHARED tenancy with cleared process bind and two orgs on real Postgres.
 */
import "reflect-metadata";
import "@/lib/sat-bff-config";
import { HttpException } from "@nestjs/common";
import { signSatelliteSession } from "@era/satellite-kit/auth/session";
import { signSatelliteRefreshToken } from "@era/satellite-kit/auth/satellite-staff-refresh";
import {
  satelliteStaffAccessCookieName,
  satelliteStaffRefreshCookieName,
} from "@era/satellite-kit/auth/satellite-staff-cookie-names";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { ensureSystemClinicRoles } from "@/lib/auth/ensure-system-clinic-roles";
import { ALL_CLINIC_PERMISSIONS } from "@/lib/auth/clinic-permissions";
import { CLINIC_ROLE } from "@/lib/clinic-roles";
import { todayBakuYmd } from "@/lib/baku-day";
import { ImportController } from "../../../nest/native/controllers/import.controller";
import { ImagingPhrasesController } from "../../../nest/native/controllers/imaging-phrases.controller";
import { AuthRefreshController } from "../../../nest/native/controllers/auth_refresh.controller";

type MockHttpRequest = {
  originalUrl?: string;
  url?: string;
  method?: string;
  headers?: { get: (name: string) => string | null };
  body?: unknown;
  get?: (name: string) => string | undefined;
};

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

jest.mock("@/lib/cron-organization-ids", () => ({
  fetchClinicPoolOrganizationIds: jest.fn(async () => [ORG_A, ORG_B]),
}));

jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    listCronOrganizationIds: jest.fn(async (fetch: () => Promise<string[]>) => fetch()),
    verifyGuestQrToken: jest.fn(async () => null),
    verifyGuestIdentityToken: jest.fn(() => null),
    requireSatelliteModule: jest.fn(async () => undefined),
  };
});

import { clearProcessOrganizationBind } from "../../../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import { runWithSatelliteTenant } from "../../../../packages/satellite-kit/src/tenancy/satellite-tenant-context";
import {
  resetRuntimeConfigMemoryForTests,
  setRuntimeConfigMemory,
} from "../../../../packages/satellite-kit/src/tenancy/runtime-config-memory";
import { defaultGuestIdentityExpiresAt } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import {
  getProcedureLoadMatrix,
  invalidateProcedureLoadCache,
} from "@/domain/planning/procedure-load.service";
import {
  clearClinicPoolCacheForTests,
  seedClinicPoolCacheForTests,
} from "@/lib/clinic-pool-tenant";
import { resolveProcedureValidateOrganizationId } from "@/lib/procedure-validate-org";
import { resolvePublicBookingOrganizationId } from "@/lib/public-booking-org";
import { resolveOrganizationIdFromPairCode } from "@/domain/lis/lis-connector-config.service";
import { InternalV1ProcedureValidateController } from "../../../nest/native/controllers/internal_v1_procedure-validate.controller";
import { BookingAvailabilityController } from "../../../nest/native/controllers/booking_availability.controller";
import { PortalSessionController } from "../../../nest/native/controllers/portal_session.controller";
import { AdminAuditController } from "../../../nest/native/controllers/admin_audit.controller";
const POOL_BOTH = [ORG_A, ORG_B];

async function ensureTenant(organizationId: string, code: string) {
  await runWithSatelliteTenant({ organizationId }, async () => {
    await prisma.tenant.upsert({
      where: { organizationId_code: { organizationId, code } },
      create: {
        organizationId,
        code,
        name: `Tenant ${code}`,
        laneGateJson: "{}",
        closedWeekdays: [],
      },
      update: {},
    });
  });
}

function mockReq(path: string, init: Partial<MockHttpRequest> = {}): MockHttpRequest {
  const headerMap = new Map(
    Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v)]),
  );
  const readHeader = (name: string): string | undefined => headerMap.get(name.toLowerCase());
  return {
    originalUrl: path,
    url: path,
    method: init.method ?? "GET",
    body: init.body,
    headers: { get: (name: string) => readHeader(name) ?? null },
    get: (name: string) => readHeader(name),
    ...init,
  };
}

describe("clinic SHARED tenant integration", () => {
  beforeAll(async () => {
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED" });
    clearProcessOrganizationBind();
    await ensureTenant(ORG_A, "shared-a");
    await ensureTenant(ORG_B, "shared-b");
  });

  afterAll(() => {
    resetRuntimeConfigMemoryForTests();
  });

  beforeEach(() => {
    invalidateProcedureLoadCache();
    clearProcessOrganizationBind();
    clearClinicPoolCacheForTests();
    const { fetchClinicPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchClinicPoolOrganizationIds.mockReset();
    fetchClinicPoolOrganizationIds.mockResolvedValue([...POOL_BOTH]);
  });

  it("isolates procedure-load cache per organization", async () => {
    const today = todayBakuYmd();
    const scheduledAt = new Date(`${today}T10:00:00+04:00`);
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      const patient = await prisma.patientRef.create({
        data: {
          organizationId: ORG_A,
          refCode: `pa-${Date.now()}`,
          fullName: "A",
        },
      });
      await prisma.procedureOrder.create({
        data: {
          organizationId: ORG_A,
          procedureCode: "PROC-A",
          procedureName: "Proc A",
          status: "PROPOSED",
          inPackage: true,
          scheduledAt,
          patientRefId: patient.id,
        },
      });
    });

    const matrixA = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      getProcedureLoadMatrix({ bypassCache: true, topN: 5, locale: "az" }),
    );
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      getProcedureLoadMatrix({ topN: 5, locale: "az" }),
    );
    const matrixB = await runWithSatelliteTenant({ organizationId: ORG_B }, async () =>
      getProcedureLoadMatrix({ topN: 5, locale: "az" }),
    );

    expect(matrixA.rows.some((r) => r.procedureCode === "PROC-A")).toBe(true);
    expect(matrixB.rows.some((r) => r.procedureCode === "PROC-A")).toBe(false);
    const cachedA = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      getProcedureLoadMatrix({ topN: 5, locale: "az" }),
    );
    expect(cachedA).toBe(matrixA);
    expect(matrixB).not.toBe(matrixA);
  });

  it("procedure-validate: legacy call without org uses sole pool member", async () => {
    const { fetchClinicPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchClinicPoolOrganizationIds.mockResolvedValue([ORG_A]);
    clearClinicPoolCacheForTests();
    const id = await resolveProcedureValidateOrganizationId(undefined, null);
    expect(id).toBe(ORG_A);
  });

  it("procedure-validate: multi-org pool fails closed without org", async () => {
    await expect(resolveProcedureValidateOrganizationId(undefined, null)).rejects.toMatchObject({
      status: 400,
    });
  });

  it("procedure-validate: internal route with explicit org and service token", async () => {
    const prior = process.env.CLINIC_INTERNAL_SERVICE_TOKEN;
    process.env.CLINIC_INTERNAL_SERVICE_TOKEN = "test-internal-token";
    const ctrl = new InternalV1ProcedureValidateController();
    const body = {
      organizationId: ORG_A,
      procedureCode: "GP-INT",
      startAt: new Date().toISOString(),
      endAt: new Date(Date.now() + 3600_000).toISOString(),
      existing: [],
    };
    const result = await ctrl.post_0(
      mockReq("/api/internal/v1/procedure-validate", {
        method: "POST",
        headers: { authorization: "Bearer test-internal-token" },
        body,
      }),
    );
    expect(result).toMatchObject({ ok: true, violations: [] });
    if (prior === undefined) delete process.env.CLINIC_INTERNAL_SERVICE_TOKEN;
    else process.env.CLINIC_INTERNAL_SERVICE_TOKEN = prior;
  });

  it("public booking resolves tenant without query org when pool has one member", async () => {
    const { fetchClinicPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchClinicPoolOrganizationIds.mockResolvedValue([ORG_A]);
    clearClinicPoolCacheForTests();
    const prior = process.env.CLINIC_PUBLIC_BOOKING_ENABLED;
    process.env.CLINIC_PUBLIC_BOOKING_ENABLED = "true";
    const ctrl = new BookingAvailabilityController();
    const out = await ctrl.get_0(mockReq("/api/booking/availability?practitionerCode=GP-01"));
    expect(out).toMatchObject({ slots: expect.any(Array) });
    if (prior === undefined) delete process.env.CLINIC_PUBLIC_BOOKING_ENABLED;
    else process.env.CLINIC_PUBLIC_BOOKING_ENABLED = prior;
  });

  it("public booking rejects client org not enabled in pool", async () => {
    await expect(
      resolvePublicBookingOrganizationId("cccccccc-cccc-4ccc-8ccc-cccccccccccc", {
        get: () => null,
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("guest portal resolves patient via pool with legacy identity token", async () => {
    const globalPersonId = `gp-${Date.now()}`;
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await prisma.patientRef.create({
        data: {
          organizationId: ORG_A,
          refCode: `pr-${Date.now()}`,
          fullName: "Portal Guest",
          globalPersonId,
        },
      });
    });
    const expiresAt = defaultGuestIdentityExpiresAt(3600);
    const kit = jest.requireMock("@era/satellite-kit") as {
      verifyGuestIdentityToken: jest.Mock;
    };
    kit.verifyGuestIdentityToken.mockReturnValueOnce({ globalPersonId, expiresAt });
    const ctrl = new PortalSessionController();
    const legacyToken = "legacy-guest-token-integration-fixture";
    const session = await ctrl.get_0(
      mockReq(`/api/portal/session?token=${encodeURIComponent(legacyToken)}`),
    );
    expect(session.patientName).toBe("Portal Guest");
    expect(session.globalPersonId).toBe(globalPersonId);
  });

  it("LIS pairing resolves organization from uuid suffix across pool", async () => {
    const suffix = ORG_A.slice(-8);
    const resolved = await resolveOrganizationIdFromPairCode(suffix);
    expect(resolved).toBe(ORG_A);
  });

  it("pool cache survives transient orch failure for portal lookups", async () => {
    seedClinicPoolCacheForTests(POOL_BOTH);
    const { fetchClinicPoolOrganizationIds } = jest.requireMock("@/lib/cron-organization-ids");
    fetchClinicPoolOrganizationIds.mockRejectedValueOnce(new Error("orch unavailable"));
    const id = await resolveProcedureValidateOrganizationId(ORG_A, null);
    expect(id).toBe(ORG_A);
  });

  it("staff admin route returns 401 without session", async () => {
    const ctrl = new AdminAuditController();
    await expect(ctrl.get_0(mockReq("/api/admin/audit"))).rejects.toBeInstanceOf(HttpException);
    await expect(ctrl.get_0(mockReq("/api/admin/audit"))).rejects.toMatchObject({ status: 401 });
  });
});

const CP_ADMIN_A = "00000000-0000-4000-8000-00000000a101";
const CP_ADMIN_B = "00000000-0000-4000-8000-00000000b102";
let phraseCodeA = "";
let phraseCodeB = "";

type StaffSeed = { userId: string; login: string };

function staffNestReq(path: string, cookies?: Record<string, string>) {
  const cookieHeader = cookies
    ? Object.entries(cookies)
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join("; ")
    : "";
  const headers: Record<string, string> = {};
  if (cookieHeader) headers.cookie = cookieHeader;
  return {
    originalUrl: path,
    url: path,
    method: "GET",
    headers,
    params: {},
    body: undefined,
    get(name: string) {
      const key = name.toLowerCase();
      if (key === "cookie") return cookieHeader || undefined;
      return headers[name] ?? headers[key];
    },
  };
}

async function seedStaffAdmin(organizationId: string, tag: string, cpId: string): Promise<StaffSeed> {
  return runWithSatelliteTenant({ organizationId }, async () => {
    await ensureSystemClinicRoles(prisma, organizationId);
    const adminRole = await prisma.role.findFirst({
      where: { organizationId, code: CLINIC_ROLE.CLINIC_ADMIN },
    });
    if (!adminRole) throw new Error("CLINIC_ADMIN role missing");
    const login = `admin-${tag}`;
    const user =
      (await prisma.user.findFirst({ where: { organizationId, login } })) ??
      (await prisma.user.create({
        data: {
          organizationId,
          login,
          fullName: `Admin ${tag}`,
          status: "ACTIVE",
          roleId: adminRole.id,
          controlPlaneUserId: cpId,
          sessionVersion: 0,
          passwordHash: "integration-placeholder", // secrets-scan:allow integration fixture password hash
        },
      }));
    return { userId: user.id, login };
  });
}

async function staffAccessCookie(organizationId: string, seed: StaffSeed, cpId: string): Promise<string> {
  return signSatelliteSession({
    sub: cpId,
    login: seed.login,
    role: CLINIC_ROLE.CLINIC_ADMIN,
    fullName: `Admin ${seed.login}`,
    organizationId,
    permissions: [...ALL_CLINIC_PERMISSIONS],
    sessionVersion: 0,
  });
}

describe("clinic SHARED staff-gated Nest routes (integration)", () => {
  const prevAuth = process.env.AUTH_JWT_SECRET;
  let seedA: StaffSeed;
  let seedB: StaffSeed;
  let cookieA: string;
  let cookieB: string;
  const accessName = () => satelliteStaffAccessCookieName(SAT_STAFF_SERVICE);
  const refreshName = () => satelliteStaffRefreshCookieName(SAT_STAFF_SERVICE);

  beforeAll(async () => {
    process.env.AUTH_JWT_SECRET = "test-secret-at-least-16-chars"; // secrets-scan:allow test fixture AUTH_JWT_SECRET
    resetRuntimeConfigMemoryForTests();
    setRuntimeConfigMemory({ deploymentTopology: "SHARED" });
    clearProcessOrganizationBind();
    await ensureTenant(ORG_A, "staff-a");
    await ensureTenant(ORG_B, "staff-b");
    seedA = await seedStaffAdmin(ORG_A, "a", CP_ADMIN_A);
    seedB = await seedStaffAdmin(ORG_B, "b", CP_ADMIN_B);
    const tag = Date.now();
    phraseCodeA = `IMG-INTEG-A-${tag}`;
    phraseCodeB = `IMG-INTEG-B-${tag}`;
    await runWithSatelliteTenant({ organizationId: ORG_A }, async () => {
      await prisma.imagingPhrase.create({
        data: {
          organizationId: ORG_A,
          organKey: "liver",
          code: phraseCodeA,
          textEn: "A",
          textRu: "A",
          textAz: "A",
        },
      });
    });
    await runWithSatelliteTenant({ organizationId: ORG_B }, async () => {
      await prisma.imagingPhrase.create({
        data: {
          organizationId: ORG_B,
          organKey: "liver",
          code: phraseCodeB,
          textEn: "B",
          textRu: "B",
          textAz: "B",
        },
      });
    });
    cookieA = await staffAccessCookie(ORG_A, seedA, CP_ADMIN_A);
    cookieB = await staffAccessCookie(ORG_B, seedB, CP_ADMIN_B);
  });

  afterAll(() => {
    if (prevAuth === undefined) delete process.env.AUTH_JWT_SECRET;
    else process.env.AUTH_JWT_SECRET = prevAuth;
  });

  beforeEach(() => {
    clearProcessOrganizationBind();
  });

  it("isolates imaging-phrases per organization with staff cookies", async () => {
    const imaging = new ImagingPhrasesController();
    const rowsA = (await imaging.get_0(
      staffNestReq("/api/imaging-phrases", { [accessName()]: cookieA }),
    )) as Array<{ code: string }>;
    const codesA = rowsA.map((r) => r.code);
    expect(codesA).toContain(phraseCodeA);
    expect(codesA).not.toContain(phraseCodeB);

    const rowsB = (await imaging.get_0(
      staffNestReq("/api/imaging-phrases", { [accessName()]: cookieB }),
    )) as Array<{ code: string }>;
    const codesB = rowsB.map((r) => r.code);
    expect(codesB).toContain(phraseCodeB);
    expect(codesB).not.toContain(phraseCodeA);
  });

  it("import list works per org and rejects unauthenticated callers", async () => {
    const importCtl = new ImportController();
    const listA = await importCtl.get_0(
      staffNestReq("/api/import", { [accessName()]: cookieA }),
    );
    const listB = await importCtl.get_0(
      staffNestReq("/api/import", { [accessName()]: cookieB }),
    );
    expect(Array.isArray(listA)).toBe(true);
    expect(Array.isArray(listB)).toBe(true);
    expect((listA as unknown[]).length).toBeGreaterThan(0);

    await expect(importCtl.get_0(staffNestReq("/api/import"))).rejects.toMatchObject({ status: 401 });
    await expect(
      imagingPhrasesNoAuth(new ImagingPhrasesController()),
    ).rejects.toMatchObject({ status: 401 });
  });

  it("refresh with only the refresh cookie mints a new access session", async () => {
    const refreshToken = await signSatelliteRefreshToken({
      sub: CP_ADMIN_A,
      organizationId: ORG_A,
      sessionVersion: 0,
    });
    const ctl = new AuthRefreshController();
    const res = {
      statusCode: 200,
      body: undefined as unknown,
      cookies: {} as Record<string, string>,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(data: unknown) {
        this.body = data;
        return this;
      },
      cookie(name: string, value: string) {
        this.cookies[name] = value;
        return this;
      },
      clearCookie() {
        return this;
      },
      setHeader() {
        return this;
      },
      headersSent: false,
    };
    await ctl.post(
      staffNestReq("/api/auth/refresh", { [refreshName()]: refreshToken }) as never,
      res as never,
    );
    expect(res.statusCode).toBe(200);
    expect(res.cookies[accessName()]).toBeTruthy();
    expect(res.body).toMatchObject({ authenticated: true, user: { id: CP_ADMIN_A } });
  });
});

async function imagingPhrasesNoAuth(ctrl: ImagingPhrasesController) {
  return ctrl.get_0(staffNestReq("/api/imaging-phrases"));
}