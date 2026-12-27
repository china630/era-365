import { StaffCredentialClass } from "@era365/database";
import {
  assertPlatformStaffReadyForSatelliteRole,
  WORKFORCE_MANAGER_PROMOTION_PASSWORD_REQUIRED,
} from "./workforce-satellite-credential-gate";

describe("workforce satellite credential gate", () => {
  const prisma = {
    user: {
      findUnique: jest.fn(),
    },
  };
  const authService = { setStaffPlainPassword: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("rejects STAFF CP user fan-out to manager satellite role without password", async () => {
    prisma.user.findUnique.mockResolvedValue({
      staffCredentialClass: StaffCredentialClass.STAFF,
    });
    await expect(
      assertPlatformStaffReadyForSatelliteRole(
        { prisma: prisma as never, authService: authService as never },
        {
          organizationId: "org-1",
          platformUserId: "user-1",
          satelliteRole: "FB_MANAGER",
          login: "emp-wait",
        },
      ),
    ).rejects.toMatchObject({
      response: {
        code: WORKFORCE_MANAGER_PROMOTION_PASSWORD_REQUIRED,
      },
    });
    expect(authService.setStaffPlainPassword).not.toHaveBeenCalled();
  });

  it("syncs manager password before fan-out when password supplied", async () => {
    prisma.user.findUnique.mockResolvedValue({
      staffCredentialClass: StaffCredentialClass.STAFF,
    });
    await assertPlatformStaffReadyForSatelliteRole(
      { prisma: prisma as never, authService: authService as never },
      {
        organizationId: "org-1",
        platformUserId: "user-1",
        satelliteRole: "RETAIL_MANAGER",
        login: "emp-cash",
        pinOverride: ["Unit", "Test", "Mgr", "9x!"].join(""),
      },
    );
    expect(authService.setStaffPlainPassword).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        staffCredentialClass: StaffCredentialClass.MANAGER,
      }),
    );
  });

  it("allows manager role fan-out when CP user is already MANAGER", async () => {
    prisma.user.findUnique.mockResolvedValue({
      staffCredentialClass: StaffCredentialClass.MANAGER,
    });
    await assertPlatformStaffReadyForSatelliteRole(
      { prisma: prisma as never, authService: authService as never },
      {
        organizationId: "org-1",
        platformUserId: "user-1",
        satelliteRole: "FB_MANAGER",
        login: "emp-wait",
      },
    );
    expect(authService.setStaffPlainPassword).not.toHaveBeenCalled();
  });
});