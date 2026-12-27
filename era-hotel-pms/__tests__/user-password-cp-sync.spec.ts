jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    syncOrchestratorStaffTierOnRoleChange: jest.fn().mockResolvedValue({ sessionVersion: 4 }),
    runWithSatelliteTenant: (_ctx: unknown, fn: () => unknown) => fn(),
  };
});

import { syncOrchestratorStaffTierOnRoleChange } from "@era/satellite-kit";
import { updateUser } from "@/lib/services/user.service";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    role: { findUnique: jest.fn() },
  },
}));

jest.mock("@/lib/request-organization", () => ({
  requestOrganizationId: () => "org-1",
}));

describe("hotel user admin password sync", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (syncOrchestratorStaffTierOnRoleChange as jest.Mock).mockResolvedValue({
      sessionVersion: 4,
    });
  });

  it("sets password at orchestrator after admin password update", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findUnique.mockResolvedValue({
      id: "local-cuid",
      organizationId: "org-1",
      roleId: "r1",
      passwordHash: "sso:no-password",
      controlPlaneUserId: "44444444-4444-4444-8444-444444444444",
      cpEmploymentId: null,
      role: { code: "HOTEL_ADMIN" },
    });
    prisma.role.findUnique.mockResolvedValue({ id: "r1" });
    prisma.user.update.mockResolvedValue({
      id: "local-cuid",
      controlPlaneUserId: "44444444-4444-4444-8444-444444444444",
      role: { code: "HOTEL_ADMIN" },
    });

    await updateUser("local-cuid", { password: "new-password-value" });

    expect(syncOrchestratorStaffTierOnRoleChange).toHaveBeenCalledWith(
      expect.objectContaining({
        platformUserId: "44444444-4444-4444-8444-444444444444",
        plainPassword: "new-password-value",
      }),
    );
  });

  it("rejects manager promotion without password via control-plane sync", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    (syncOrchestratorStaffTierOnRoleChange as jest.Mock).mockRejectedValueOnce(
      Object.assign(
        new Error("Manager promotion requires a new complex password in the same request (minimum 8 characters, not a 4–8 digit PIN)"),
        { status: 400 },
      ),
    );
    prisma.user.findUnique.mockResolvedValue({
      id: "local-cuid",
      organizationId: "org-1",
      roleId: "r1",
      login: "hstaff3",
      passwordHash: "sso:no-password",
      controlPlaneUserId: "44444444-4444-4444-8444-444444444444",
      cpEmploymentId: null,
      role: { code: "Receptionist" },
    });
    prisma.role.findUnique.mockResolvedValue({ id: "r2", code: "Manager" });

    await expect(updateUser("local-cuid", { roleId: "r2" })).rejects.toMatchObject({
      status: 400,
    });
  });
});