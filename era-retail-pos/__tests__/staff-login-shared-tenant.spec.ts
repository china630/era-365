import { clearProcessOrganizationBind } from "../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import {
  resolveSatelliteTenantOrgId,
  runWithSatelliteTenant,
} from "../../packages/satellite-kit/src/tenancy/satellite-tenant-context";
import { ensureSystemRoles } from "@/lib/auth/ensure-system-retail-roles";
import { getUserWithRoleById } from "@/lib/retail-auth.service";
import { prisma } from "@/lib/prisma";

jest.mock("@/lib/prisma", () => ({
  prisma: {},
}));

jest.mock("@/lib/auth/ensure-system-retail-roles", () => ({
  ensureSystemRoles: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/lib/retail-auth.service", () => ({
  getUserWithRoleById: jest.fn(),
  recordStaffLogin: jest.fn().mockResolvedValue(undefined),
}));

const ORG = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("retail unified login post-auth (SHARED simulation)", () => {
  beforeEach(() => {
    clearProcessOrganizationBind();
    jest.clearAllMocks();
  });

  it("post-auth bootstrap sees ALS tenant, not process bind", async () => {
    (getUserWithRoleById as jest.Mock).mockResolvedValue({
      id: "u1",
      login: "cashier",
      fullName: "Cashier",
      role: { code: "CASHIER" },
    });

    const auth = { organizationId: ORG, user: { id: "u1" } };
    let tenantDuring = "";
    await runWithSatelliteTenant({ organizationId: auth.organizationId }, async () => {
      tenantDuring = resolveSatelliteTenantOrgId();
      await ensureSystemRoles(prisma, auth.organizationId);
      await getUserWithRoleById(auth.user.id);
    });
    expect(tenantDuring).toBe(ORG);
    expect(ensureSystemRoles).toHaveBeenCalled();
    expect(() => resolveSatelliteTenantOrgId()).toThrow(/not bound/);
  });
});