jest.mock("@era/satellite-kit", () => {
  const tenancy = jest.requireActual(
    "../../packages/satellite-kit/src/tenancy/satellite-tenant-context",
  );
  return {
    runInSatelliteTenant: tenancy.runInSatelliteTenant,
  };
});

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findFirst: jest.fn() },
    outlet: { findMany: jest.fn(), findFirst: jest.fn() },
  },
}));

jest.mock("@/lib/fnb-org-profile", () => ({
  getFnbOrgProfile: jest.fn().mockResolvedValue({
    organizationId: "770e8400-e29b-41d4-a716-446655440002",
    edition: "fnb",
    hotelMode: true,
    enabledPresets: [],
    waiterPinPacks: 1,
    activeModules: [],
    businessDayStart: "06:00",
  }),
}));

jest.mock("@/lib/auth/ensure-system-fnb-roles", () => ({
  ensureSystemFnbRoles: jest.fn().mockResolvedValue(undefined),
  resolveFnbEdition: jest.fn(() => "fnb"),
}));

jest.mock("@/lib/labor-pin", () => ({
  listTerminalStaffRoster: jest.fn().mockResolvedValue([{ id: "s1", staffCode: "W1", fullName: "Waiter" }]),
}));

import { clearProcessOrganizationBind } from "../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import { resolveSatelliteTenantOrgId } from "../../packages/satellite-kit/src/tenancy/satellite-tenant-context";
import { prisma } from "@/lib/prisma";
import { runFnbTerminalBindAfterAuth } from "@/lib/fnb-terminal-bind.flow";

const ORG = "770e8400-e29b-41d4-a716-446655440002";
const OUTLET = "880e8400-e29b-41d4-a716-446655440003";

const managerAuth = {
  ok: true as const,
  user: {
    id: "user-local",
    login: "anar-1983",
    status: "ACTIVE",
    organizationId: ORG,
    role: { code: "FB_MANAGER", permissionsJson: "[]" },
  },
  organizationId: ORG,
  orchestratorUserId: "00000000-0000-4000-8000-0000000178",
  sessionVersion: 1,
  verified: {} as never,
};

describe("runFnbTerminalBindAfterAuth (SHARED — process bind cleared)", () => {
  beforeEach(() => {
    clearProcessOrganizationBind();
    jest.clearAllMocks();
  });

  it("lists till outlets when outletId omitted (needOutlet) without process bind", async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({
      id: "user-local",
      login: "anar-1983",
      email: null,
      fullName: "Manager",
      status: "ACTIVE",
      role: { code: "FB_MANAGER", permissionsJson: "[]" },
    });
    (prisma.outlet.findMany as jest.Mock).mockResolvedValue([
      { id: OUTLET, code: "T-01", name: "Till", shapeHint: null },
    ]);

    const flow = await runFnbTerminalBindAfterAuth({ auth: managerAuth, outletId: "" });
    expect(flow).toEqual({
      kind: "needOutlet",
      outlets: [{ id: OUTLET, code: "T-01", name: "Till", shapeHint: null }],
    });
    expect(() => resolveSatelliteTenantOrgId()).toThrow(/organization context|not bound/i);
  });

  it("binds a till outlet when outletId is set", async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({
      id: "user-local",
      login: "anar-1983",
      email: null,
      fullName: "Manager",
      status: "ACTIVE",
      role: { code: "FB_MANAGER", permissionsJson: "[]" },
    });
    (prisma.outlet.findFirst as jest.Mock).mockResolvedValue({
      id: OUTLET,
      code: "T-01",
      name: "Till",
      capTill: true,
    });

    const flow = await runFnbTerminalBindAfterAuth({ auth: managerAuth, outletId: OUTLET });
    expect(flow.kind).toBe("bound");
    if (flow.kind === "bound") {
      expect(flow.outlet.id).toBe(OUTLET);
      expect("staff" in flow).toBe(false);
    }
  });
});