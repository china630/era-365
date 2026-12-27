jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    setOrchestratorStaffPlainPassword: jest.fn().mockResolvedValue({ sessionVersion: 4 }),
    runWithSatelliteTenant: (_ctx: unknown, fn: () => unknown) => fn(),
  };
});

import { setOrchestratorStaffPlainPassword } from "@era/satellite-kit";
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
  beforeEach(() => jest.clearAllMocks());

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

    expect(setOrchestratorStaffPlainPassword).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "44444444-4444-4444-8444-444444444444",
        plainPassword: "new-password-value",
      }),
    );
  });
});