import { clearProcessOrganizationBind } from "../../packages/satellite-kit/src/tenancy/organization-bind-runtime";
import {
  resolveSatelliteTenantOrgId,
  runWithSatelliteTenant,
} from "../../packages/satellite-kit/src/tenancy/satellite-tenant-context";
import { completeStaffLoginAfterAuth } from "@/lib/services/hotel-auth.service";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      update: jest.fn().mockResolvedValue({}),
      findUnique: jest.fn().mockResolvedValue({
        id: "user-1",
        status: "ACTIVE",
        login: "reception",
        role: { code: "Receptionist" },
      }),
    },
  },
}));

jest.mock("@/lib/auth/ensure-system-hotel-roles", () => ({
  ensureSystemHotelRoles: jest.fn().mockResolvedValue(undefined),
}));

const ORG = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("hotel unified login post-auth (SHARED simulation)", () => {
  beforeEach(() => {
    clearProcessOrganizationBind();
  });

  it("completeStaffLoginAfterAuth runs with explicit runWithSatelliteTenant when process bind is cleared", async () => {
    const authOrg = ORG;
    let tenantDuring = "";
    await runWithSatelliteTenant({ organizationId: authOrg }, async () => {
      tenantDuring = resolveSatelliteTenantOrgId();
      const refreshed = await completeStaffLoginAfterAuth("user-1", authOrg);
      expect(refreshed?.status).toBe("ACTIVE");
    });
    expect(tenantDuring).toBe(ORG);
    expect(() => resolveSatelliteTenantOrgId()).toThrow(/not bound/);
  });
});