import { BadRequestException } from "@nestjs/common";
import { MembershipDeactivationSource } from "@era365/database";
import { WorkforceProvisionService } from "./workforce-provision.service";

const ORG = "44444444-4444-4444-8444-444444444444";
const EMP = "08e0a901-1234-4678-9abc-def012345678";
const USER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ACTOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

describe("WorkforceProvisionService.terminate membership", () => {
  const employment = {
    id: EMP,
    organizationId: ORG,
    platformUserId: USER,
    globalPersonId: "11111111-1111-4111-8111-111111111111",
    financeEmployeeId: null,
    orgUnit: { name: "Front" },
    position: { name: "Clerk" },
  };
  const prisma = {
    workforceEmployment: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    workforceRoleBinding: {
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    workforceManualGrant: { updateMany: jest.fn() },
  };
  const scope = {
    resolveScopeForCommercialOrg: jest.fn().mockResolvedValue({
      workforceScopeId: "scope",
      workforceScope: { anchorOrganizationId: ORG },
    }),
  };
  const seats = { releaseSeat: jest.fn() };
  const audit = { log: jest.fn() };
  const satelliteEvents = { enqueue: jest.fn() };
  const personnelOrders = {
    ensureDraftForMutation: jest.fn().mockResolvedValue(null),
    assertTerminateAllowed: jest.fn(),
  };
  const membershipAccess = {
    assertWorkforceDeactivationAllowed: jest.fn(),
    deactivate: jest.fn().mockResolvedValue({ ok: true, alreadyDeactivated: false }),
    recordBinding: jest.fn(),
  };

  const authService = {
    syncPlatformStaffFromEmployment: jest.fn(),
  };

  const svc = new WorkforceProvisionService(
    prisma as never,
    {} as never,
    {} as never,
    scope as never,
    {} as never,
    {} as never,
    seats as never,
    audit as never,
    satelliteEvents as never,
    {} as never,
    personnelOrders as never,
    authService as never,
    undefined,
    membershipAccess as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.workforceEmployment.findFirst.mockResolvedValue(employment);
    membershipAccess.deactivate.mockResolvedValue({
      ok: true,
      alreadyDeactivated: false,
    });
  });

  it("deactivates the org membership after termination without a second satellite revoke", async () => {
    await svc.terminate(ORG, EMP, ACTOR);
    expect(membershipAccess.assertWorkforceDeactivationAllowed).toHaveBeenCalledWith(
      ORG,
      USER,
    );
    expect(prisma.workforceEmployment.update).toHaveBeenCalledWith({
      where: { id: EMP },
      data: { status: "TERMINATED" },
    });
    expect(membershipAccess.deactivate).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG,
        targetUserId: USER,
        actorUserId: ACTOR,
        source: MembershipDeactivationSource.WORKFORCE_TERMINATION,
        revokeSatellites: false,
      }),
    );
  });

  it("does not terminate the employment when the member is the owner", async () => {
    membershipAccess.assertWorkforceDeactivationAllowed.mockRejectedValue(
      new BadRequestException("CANNOT_TERMINATE_OWNER_MEMBERSHIP"),
    );
    await expect(svc.terminate(ORG, EMP, ACTOR)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.workforceEmployment.update).not.toHaveBeenCalled();
    expect(membershipAccess.deactivate).not.toHaveBeenCalled();
  });
});
