import { BadRequestException } from "@nestjs/common";
import { StaffCredentialClass } from "@era365/database";
import { AuthService } from "./auth.service";

describe("AuthService upsertSatelliteStaffAccount manager promotion (internal S2S route)", () => {
  it("rejects STAFF→MANAGER without plainPassword before mutating CP user", async () => {
    const userId = "44444444-4444-4444-8444-444444444444";
    const orgId = "770e8400-e29b-41d4-a716-446655440002";
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          id: userId,
          staffCredentialClass: StaffCredentialClass.STAFF,
          sessionVersion: 1,
        }),
        update: jest.fn(),
      },
    };
    const svc = new AuthService(
      prisma as never,
      {} as never,
      {} as never,
      { get: () => undefined } as never,
      {} as never,
      {} as never,
    );
    await expect(
      svc.upsertSatelliteStaffAccount({
        organizationId: orgId,
        login: "emp-wait",
        platformUserId: userId,
        staffCredentialClass: StaffCredentialClass.MANAGER,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});