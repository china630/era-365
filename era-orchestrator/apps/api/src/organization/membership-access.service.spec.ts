import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  MembershipDeactivationSource,
  OrganizationMembershipEventType,
  UserRole,
} from "@era365/database";
import { MembershipAccessService } from "./membership-access.service";

const ORG = "44444444-4444-4444-8444-444444444444";
const OTHER_ORG = "55555555-5555-4555-8555-555555555555";
const ACTOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MEMBER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const EMP = "08e0a901-1234-4678-9abc-def012345678";

function harness() {
  const membership = {
    userId: MEMBER,
    organizationId: ORG,
    role: UserRole.ADMIN as UserRole,
    organizationRoleId: "role-1",
    deletedAt: null as Date | null,
    deletedByUserId: null as string | null,
    deletedReason: null as string | null,
    deactivationSource: null as MembershipDeactivationSource | null,
    isHome: true,
  };
  const tx = {
    organizationMembership: {
      update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
        Object.assign(membership, data);
        return membership;
      }),
    },
    organizationMembershipEvent: { create: jest.fn().mockResolvedValue({ id: "ev" }) },
    auditLog: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: "audit" }),
    },
  };
  const prisma = {
    organization: {
      findUnique: jest.fn().mockResolvedValue({ id: ORG, ownerId: "owner-1" }),
    },
    organizationMembership: {
      findUnique: jest.fn(async () => ({ ...membership })) as jest.Mock,
      findMany: jest.fn(),
      update: tx.organizationMembership.update,
    },
    organizationMembershipEvent: tx.organizationMembershipEvent,
    user: { findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    workforceEmployment: { findMany: jest.fn().mockResolvedValue([]) },
    workforceRoleBinding: {
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn(),
      update: jest.fn(),
    },
    workforceManualGrant: { updateMany: jest.fn() },
    orgUnitCommercialLink: { findUnique: jest.fn().mockResolvedValue(null) },
    auditLog: tx.auditLog,
    $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  const satelliteEvents = { enqueue: jest.fn().mockResolvedValue({ jobId: "j" }) };
  const svc = new MembershipAccessService(prisma as never, satelliteEvents as never);
  return { svc, prisma, tx, satelliteEvents, membership };
}

describe("MembershipAccessService", () => {
  it("refuses to deactivate the actor", async () => {
    const { svc } = harness();
    await expect(
      svc.deactivate({
        organizationId: ORG,
        targetUserId: ACTOR,
        actorUserId: ACTOR,
        source: MembershipDeactivationSource.MANUAL,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("refuses to deactivate the organization owner", async () => {
    const { svc, prisma } = harness();
    prisma.organization.findUnique.mockResolvedValue({ id: ORG, ownerId: MEMBER });
    await expect(
      svc.deactivate({
        organizationId: ORG,
        targetUserId: MEMBER,
        actorUserId: ACTOR,
        source: MembershipDeactivationSource.MANUAL,
      }),
    ).rejects.toThrow("CANNOT_DEACTIVATE_OWNER");
  });

  it("soft-deletes, writes history and audit, and revokes this org's satellite access", async () => {
    const { svc, prisma, tx, satelliteEvents, membership } = harness();
    prisma.workforceEmployment.findMany.mockResolvedValue([
      {
        id: EMP,
        globalPersonId: "11111111-1111-4111-8111-111111111111",
        financeEmployeeId: null,
      },
    ]);
    prisma.workforceRoleBinding.findMany.mockResolvedValue([
      {
        id: "bind-1",
        satelliteKey: "industry_hotel_pms",
        satelliteRole: "RECEPTION",
        satelliteUserId: "sat-user",
      },
    ]);
    prisma.orgUnitCommercialLink.findUnique.mockResolvedValue({
      workforceScope: { anchorOrganizationId: ORG },
    });

    const result = await svc.deactivate({
      organizationId: ORG,
      targetUserId: MEMBER,
      actorUserId: ACTOR,
      source: MembershipDeactivationSource.MANUAL,
      reason: "left the desk",
    });

    expect(result).toEqual({ ok: true, alreadyDeactivated: false });
    expect(membership.deletedAt).toBeInstanceOf(Date);
    expect(membership.deletedByUserId).toBe(ACTOR);
    expect(membership.deletedReason).toBe("left the desk");
    expect(membership.deactivationSource).toBe(MembershipDeactivationSource.MANUAL);
    expect(membership.isHome).toBe(false);
    expect(tx.organizationMembershipEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          eventType: OrganizationMembershipEventType.DEACTIVATED,
          organizationId: ORG,
          userId: MEMBER,
          source: MembershipDeactivationSource.MANUAL,
        }),
      }),
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "MEMBERSHIP_DEACTIVATED" }),
      }),
    );
    expect(prisma.workforceRoleBinding.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ employmentId: EMP }),
      }),
    );
    expect(prisma.workforceManualGrant.updateMany).toHaveBeenCalled();
    expect(satelliteEvents.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "STAFF_DEACTIVATED",
        organizationId: ORG,
      }),
    );
    expect(prisma.workforceEmployment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: ORG, platformUserId: MEMBER },
      }),
    );
    expect(OTHER_ORG).not.toBe(ORG);
  });

  it("does not touch another organization's membership row", async () => {
    const { svc, prisma } = harness();
    await svc.deactivate({
      organizationId: ORG,
      targetUserId: MEMBER,
      actorUserId: ACTOR,
      source: MembershipDeactivationSource.MANUAL,
    });
    const where = (prisma.organizationMembership.findUnique as jest.Mock).mock
      .calls[0][0].where;
    expect(where.userId_organizationId.organizationId).toBe(ORG);
  });

  it("restore sets the chosen role and records that a termination stays terminated", async () => {
    const { svc, membership, tx } = harness();
    membership.deletedAt = new Date("2026-12-01T00:00:00.000Z");
    membership.deactivationSource = MembershipDeactivationSource.WORKFORCE_TERMINATION;
    membership.role = UserRole.USER;

    const result = await svc.restore({
      organizationId: ORG,
      targetUserId: MEMBER,
      actorUserId: ACTOR,
      donorRole: UserRole.ACCOUNTANT,
      organizationRoleId: "role-acc",
    });

    expect(result.employmentRemainsTerminated).toBe(true);
    expect(membership.deletedAt).toBeNull();
    expect(membership.role).toBe(UserRole.ACCOUNTANT);
    expect(membership.deactivationSource).toBeNull();
    const types = tx.organizationMembershipEvent.create.mock.calls.map(
      (call: [{ data: { eventType: string } }]) => call[0].data.eventType,
    );
    expect(types).toContain(OrganizationMembershipEventType.RESTORED);
    expect(types).toContain(OrganizationMembershipEventType.ROLE_CHANGED);
    expect(tx.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: "MEMBERSHIP_RESTORED" }),
      }),
    );
  });

  it("workforce termination of the owner is refused before any write", async () => {
    const { svc, prisma } = harness();
    prisma.organization.findUnique.mockResolvedValue({ id: ORG, ownerId: MEMBER });
    await expect(
      svc.assertWorkforceDeactivationAllowed(ORG, MEMBER),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.organizationMembership.findUnique).not.toHaveBeenCalled();
  });

  it("skips workforce deactivation when the user has no membership", async () => {
    const { svc, prisma } = harness();
    prisma.organizationMembership.findUnique.mockResolvedValue(null);
    const result = await svc.deactivate({
      organizationId: ORG,
      targetUserId: MEMBER,
      actorUserId: ACTOR,
      source: MembershipDeactivationSource.WORKFORCE_TERMINATION,
    });
    expect(result).toEqual({ ok: true, alreadyDeactivated: false, skipped: true });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("marks an already deactivated member as workforce termination", async () => {
    const { svc, prisma, membership } = harness();
    membership.deletedAt = new Date("2026-12-01T00:00:00.000Z");
    membership.deactivationSource = MembershipDeactivationSource.MANUAL;
    const result = await svc.deactivate({
      organizationId: ORG,
      targetUserId: MEMBER,
      actorUserId: ACTOR,
      source: MembershipDeactivationSource.WORKFORCE_TERMINATION,
      reason: "workforce termination",
      revokeSatellites: false,
    });
    expect(result.alreadyDeactivated).toBe(true);
    expect(prisma.organizationMembership.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          deactivationSource: MembershipDeactivationSource.WORKFORCE_TERMINATION,
        }),
      }),
    );
    expect(prisma.organizationMembershipEvent.create).toHaveBeenCalled();
  });

  it("returns not found when the member is missing", async () => {
    const { svc, prisma } = harness();
    prisma.organizationMembership.findUnique.mockResolvedValue(null);
    await expect(
      svc.deactivate({
        organizationId: ORG,
        targetUserId: MEMBER,
        actorUserId: ACTOR,
        source: MembershipDeactivationSource.MANUAL,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
