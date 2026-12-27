jest.mock("@era/satellite-kit", () => {
  const actual = jest.requireActual("@era/satellite-kit");
  return {
    ...actual,
    pushStaffPasswordHashToControlPlane: jest.fn().mockResolvedValue(undefined),
    runWithSatelliteTenant: (_ctx: unknown, fn: () => unknown) => fn(),
  };
});

import { pushStaffPasswordHashToControlPlane } from "@era/satellite-kit";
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

jest.mock("@/lib/auth/password", () => ({
  hashPassword: jest.fn().mockResolvedValue("hashed-next"),
}));

describe("hotel user admin password sync", () => {
  beforeEach(() => jest.clearAllMocks());

  it("pushes replace to control plane after admin password update", async () => {
    const { prisma } = jest.requireMock("@/lib/prisma");
    prisma.user.findUnique.mockResolvedValue({
      id: "local-cuid",
      organizationId: "org-1",
      roleId: "r1",
      passwordHash: "old",
      cpEmploymentId: null,
      role: { code: "HOTEL_ADMIN" },
    });
    prisma.role.findUnique.mockResolvedValue({ id: "r1" });
    prisma.user.update.mockResolvedValue({
      id: "local-cuid",
      controlPlaneUserId: "44444444-4444-4444-8444-444444444444",
      passwordHash: "hashed-next",
      role: { code: "HOTEL_ADMIN" },
    });

    await updateUser("local-cuid", { password: "new-password-value" });

    expect(pushStaffPasswordHashToControlPlane).toHaveBeenCalledWith(
      expect.objectContaining({
        localUser: expect.objectContaining({ passwordHash: "hashed-next" }),
        label: "satellite:industry_hotel_pms:admin-update",
      }),
    );
  });
});