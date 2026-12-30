/**
 * Fast unit harness (mocked Prisma). Canonical SHARED proof with real DB:
 * `__tests__/integration/fnb-shared-auth-tenant.integration.spec.ts` (workflow fnb-integration.yml).
 */
const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const OUTLET_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const STAFF_A = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const als = { organizationId: undefined as string | undefined };

jest.mock("@era/satellite-kit", () => {
  const tenancy = jest.requireActual(
    "../../packages/satellite-kit/src/tenancy/satellite-tenant-context",
  );
  const orgBind = jest.requireActual(
    "../../packages/satellite-kit/src/tenancy/organization-bind-runtime",
  );
  const rosterLink = jest.requireActual(
    "../../packages/satellite-kit/src/auth/roster-orchestrator-staff-link",
  );
  return {
    ...tenancy,
    clearProcessOrganizationBind: orgBind.clearProcessOrganizationBind,
    rosterPinSessionPrincipal: rosterLink.rosterPinSessionPrincipal,
    enterSatelliteTenant: (ctx: { organizationId?: string }) => {
      als.organizationId = ctx.organizationId?.trim();
      tenancy.enterSatelliteTenant(ctx);
    },
    readSatelliteStaffSession: jest.fn(),
    sessionHasRole: () => false,
    authCookieName: () => "era_fnb_session",
  };
});

jest.mock("@/lib/prisma", () => ({
  prisma: {
    staffRoster: { findUnique: jest.fn() },
    user: { findFirst: jest.fn() },
    role: { findFirst: jest.fn() },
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
  },
}));

jest.mock("@/lib/fnb-module-gate", () => ({
  requireFnbSatellite: jest.fn(async () => undefined),
}));

jest.mock("@/lib/auth/fnb-permission.service", () => ({
  editionForOrg: jest.fn(async () => "fnb"),
  permissionsForRoleCode: jest.fn(async () => []),
}));

jest.mock("@/lib/nest-http-context", () => ({
  nestHttpFrame: () => ({
    cookies: { get: () => ({ value: "session-cookie" }) },
    headers: { get: () => null },
  }),
}));

jest.mock("@/lib/labor-pin", () => ({
  listTerminalStaffRoster: jest.fn().mockResolvedValue([
    { id: STAFF_A, staffCode: "W1", fullName: "Waiter A" },
  ]),
}));

import { clearProcessOrganizationBind } from "../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import { runWithSatelliteTenant } from "../../packages/satellite-kit/src/tenancy/satellite-tenant-context";
import { rosterPinSessionPrincipal } from "../../packages/satellite-kit/src/auth/roster-orchestrator-staff-link";
import { readSatelliteStaffSession } from "@era/satellite-kit";
import { listTerminalStaffRoster } from "@/lib/labor-pin";
import { prisma } from "@/lib/prisma";

describe("fnb SHARED auth tenant reference flow", () => {
  const prevSecret = process.env.AUTH_JWT_SECRET;

  beforeAll(() => {
    process.env.AUTH_JWT_SECRET = "test-secret-at-least-16-chars"; // secrets-scan:allow test fixture AUTH_JWT_SECRET
  });

  afterAll(() => {
    if (prevSecret === undefined) delete process.env.AUTH_JWT_SECRET;
    else process.env.AUTH_JWT_SECRET = prevSecret;
  });

  beforeEach(() => {
    clearProcessOrganizationBind();
    als.organizationId = undefined;
    jest.clearAllMocks();
  });

  it("terminal roster under explicit tenant for org A and org B", async () => {
    const rosterA = await runWithSatelliteTenant({ organizationId: ORG_A }, async () =>
      await listTerminalStaffRoster(ORG_A, OUTLET_A),
    );
    expect(rosterA).toHaveLength(1);

    await runWithSatelliteTenant({ organizationId: ORG_B }, async () =>
      await listTerminalStaffRoster(ORG_B, OUTLET_A),
    );
    expect(listTerminalStaffRoster).toHaveBeenLastCalledWith(ORG_B, OUTLET_A);
  });

  it("PIN session sub = StaffRoster.id and getSatelliteSession binds tenant", async () => {
    const { sessionSub, sessionLogin } = rosterPinSessionPrincipal({
      rosterStaffId: STAFF_A,
      rosterStaffCode: "CODE1",
      linkedUser: {
        id: "user-local",
        login: "waiter-login",
        controlPlaneUserId: "00000000-0000-4000-8000-000000000099",
      },
    });
    expect(sessionSub).toBe(STAFF_A);
    expect(sessionLogin).toBe("waiter-login");

    (readSatelliteStaffSession as jest.Mock).mockResolvedValue({
      session: {
        organizationId: ORG_A,
        sub: sessionSub,
        pin: true,
        role: "FB_WAITER",
        permissions: [],
      },
      user: { organizationId: ORG_A, active: true, role: null },
    });
    (prisma.staffRoster.findUnique as jest.Mock).mockResolvedValue({
      organizationId: ORG_A,
      active: true,
    });

    const { getSatelliteSession } = await import("@/lib/session");

    const session = await getSatelliteSession();
    expect(session?.sub).toBe(STAFF_A);
    expect(session?.organizationId).toBe(ORG_A);
    expect(session?.pin).toBe(true);
  });

});