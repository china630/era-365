import { ForbiddenException, ValidationPipe } from "@nestjs/common";
import { UserRole } from "@era365/database";
import {
  ApproveAccessDto,
  CreateInviteDto,
  RestoreMemberDto,
} from "./dto/organization.dto";
import { OrganizationService } from "./organization.service";

const ORG = "44444444-4444-4444-8444-444444444444";
const ACTOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MEMBER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CLONE = "DESK_OWNER";

function roleRow(code: string, cloneFromCode: string | null = null) {
  return {
    id: `role-${code}`,
    organizationId: ORG,
    code,
    name: code,
    isSystem: cloneFromCode == null && code !== CLONE,
    cloneFromCode,
    permissionsJson: "[]",
  };
}

function service() {
  const prisma = {
    organizationRole: {
      findFirst: jest.fn(async ({ where }: { where: { code: string } }) => {
        if (where.code === CLONE) return roleRow(CLONE, UserRole.OWNER);
        return roleRow(where.code, null);
      }),
      create: jest.fn(),
      update: jest.fn(),
    },
    organizationMembership: {
      findUnique: jest.fn().mockResolvedValue({
        userId: MEMBER,
        organizationId: ORG,
        role: UserRole.USER,
        deletedAt: new Date("2026-12-01T00:00:00.000Z"),
      }),
      findFirst: jest.fn(),
    },
    organizationInvite: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
    },
    accessRequest: {
      findFirst: jest.fn().mockResolvedValue({
        id: "req-1",
        organizationId: ORG,
        requesterId: MEMBER,
        status: "PENDING",
      }),
    },
    user: { findUnique: jest.fn() },
    $transaction: jest.fn(),
  };
  const membershipAccess = { restore: jest.fn() };
  const svc = new OrganizationService(prisma as never, membershipAccess as never);
  return { svc, prisma, membershipAccess };
}

describe("OrganizationService owner assignment", () => {
  it("rejects restoring a member as OWNER", async () => {
    const { svc, membershipAccess } = service();
    await expect(
      svc.restoreMember(ORG, ACTOR, MEMBER, UserRole.OWNER),
    ).rejects.toThrow("CANNOT_ASSIGN_OWNER");
    expect(membershipAccess.restore).not.toHaveBeenCalled();
  });

  it("rejects restoring a member with a role cloned from OWNER", async () => {
    const { svc, membershipAccess } = service();
    await expect(
      svc.restoreMember(ORG, ACTOR, MEMBER, UserRole.USER, CLONE),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(membershipAccess.restore).not.toHaveBeenCalled();
  });

  it("rejects inviting with OWNER or a role cloned from OWNER", async () => {
    const { svc, prisma } = service();
    await expect(
      svc.createInvite(ORG, ACTOR, "new@example.com", UserRole.OWNER),
    ).rejects.toThrow("CANNOT_ASSIGN_OWNER");
    await expect(
      svc.createInvite(ORG, ACTOR, "new@example.com", UserRole.USER, CLONE),
    ).rejects.toThrow("CANNOT_ASSIGN_OWNER");
    expect(prisma.organizationInvite.create).not.toHaveBeenCalled();
  });

  it("rejects approving an access request as OWNER or a role cloned from OWNER", async () => {
    const { svc, prisma } = service();
    await expect(
      svc.decideAccessRequest(
        ORG,
        "req-1",
        ACTOR,
        UserRole.ADMIN,
        true,
        UserRole.OWNER,
      ),
    ).rejects.toThrow("CANNOT_ASSIGN_OWNER");
    await expect(
      svc.decideAccessRequest(
        ORG,
        "req-1",
        ACTOR,
        UserRole.ADMIN,
        true,
        UserRole.USER,
        CLONE,
      ),
    ).rejects.toThrow("CANNOT_ASSIGN_OWNER");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe("Team role DTOs reject OWNER", () => {
  const pipe = new ValidationPipe({ whitelist: true, transform: true });

  it("rejects OWNER on invite, approval, and restore", async () => {
    await expect(
      pipe.transform(
        { email: "new@example.com", role: UserRole.OWNER },
        { type: "body", metatype: CreateInviteDto },
      ),
    ).rejects.toBeTruthy();
    await expect(
      pipe.transform(
        { role: UserRole.OWNER },
        { type: "body", metatype: ApproveAccessDto },
      ),
    ).rejects.toBeTruthy();
    await expect(
      pipe.transform(
        { organizationRoleCode: "OWNER" },
        { type: "body", metatype: RestoreMemberDto },
      ),
    ).rejects.toBeTruthy();
  });
});
