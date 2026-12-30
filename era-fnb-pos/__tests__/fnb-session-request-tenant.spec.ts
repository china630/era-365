/**
 * Regression: after getSatelliteSession(), Prisma tenant helpers must see the session org.
 */
const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const als = { organizationId: undefined as string | undefined };

jest.mock("@/lib/nest-http-context", () => ({
  nestHttpFrame: () => ({
    cookies: { get: () => ({ value: "session-cookie" }) },
    headers: { get: () => null },
  }),
}));

jest.mock("@/lib/prisma", () => ({
  prisma: {
    fnbOrgProfile: {
      findUnique: jest.fn(async ({ where }: { where: { organizationId: string } }) => ({
        organizationId: where.organizationId,
        edition: "fnb",
        hotelMode: false,
        enabledPresets: [],
        waiterPinPacks: 1,
        activeModules: [],
        businessDayStart: "06:00",
      })),
    },
    staffRoster: { findUnique: jest.fn() },
    user: { findFirst: jest.fn() },
    role: { findFirst: jest.fn() },
  },
}));

jest.mock("@/lib/fnb-module-gate", () => ({
  requireFnbSatellite: jest.fn(async () => undefined),
}));

jest.mock("@era/satellite-kit", () => ({
  enterSatelliteTenant: (ctx: { organizationId?: string }) => {
    als.organizationId = ctx.organizationId?.trim();
  },
  resolveSatelliteTenantOrgId: () => als.organizationId ?? undefined,
  getSatelliteTenantContext: () =>
    als.organizationId ? { organizationId: als.organizationId } : undefined,
  readSatelliteStaffSession: jest.fn(async () => ({
    session: {
      organizationId: ORG,
      sub: "user-1",
      role: "BUSINESS_OWNER",
      permissions: [],
    },
    user: {
      organizationId: ORG,
      active: true,
      role: { code: "BUSINESS_OWNER", permissionsJson: "[]" },
    },
  })),
  sessionHasRole: () => false,
}));

import { readSatelliteStaffSession } from "@era/satellite-kit";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";

describe("getSatelliteSession request tenant binding", () => {
  beforeEach(() => {
    als.organizationId = undefined;
    jest.clearAllMocks();
  });

  it("re-binds org so a subsequent tenant prisma call succeeds in the same request", async () => {
    const { getSatelliteSession } = await import("@/lib/session");
    const { requestOrganizationId } = await import("@/lib/request-organization");

    const session = await getSatelliteSession();
    expect(session?.organizationId).toBe(ORG);
    expect(readSatelliteStaffSession).toHaveBeenCalled();
    expect(requestOrganizationId()).toBe(ORG);

    await expect(getFnbOrgProfile()).resolves.toMatchObject({ organizationId: ORG });
  });
});