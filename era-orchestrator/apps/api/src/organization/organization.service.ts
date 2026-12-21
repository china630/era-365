import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  AccessRequestStatus,
  InviteStatus,
  MembershipDeactivationSource,
  OrganizationMembershipEventType,
  UserRole,
} from "@era365/database";
import { ControlPlanePrismaService } from "../prisma/control-plane-prisma.service";
import { blindIndexCandidatesForVoen } from "../common/utils/voen-blind-index";
import { appendMembershipEvent } from "./membership-history";
import { MembershipAccessService } from "./membership-access.service";

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: ControlPlanePrismaService,
    private readonly membershipAccess: MembershipAccessService,
  ) {}

  /**
   * Resolve donor UserRole + OrganizationRole id for membership/invite binding.
   */
  private async resolveMembershipRoleBinding(
    organizationId: string,
    organizationRoleCode: string | undefined,
    fallbackRole: UserRole,
  ): Promise<{ donorRole: UserRole; organizationRoleId: string | null }> {
    const { ensureSystemCpRoles } = await import(
      "../auth/ensure-system-cp-roles"
    );
    const {
      donorUserRoleForOrgRole,
      isSystemCpRoleCode,
    } = await import("../auth/cp-permissions");
    await ensureSystemCpRoles(this.prisma, organizationId);

    const code = (organizationRoleCode ?? fallbackRole).trim();
    const orgRole = await this.prisma.organizationRole.findFirst({
      where: { organizationId, code },
    });
    if (!orgRole) {
      if (isSystemCpRoleCode(fallbackRole)) {
        const systemRow = await this.prisma.organizationRole.findFirst({
          where: { organizationId, code: fallbackRole },
        });
        this.assertAssignableMembershipRole(fallbackRole, fallbackRole, null);
        return {
          donorRole: fallbackRole,
          organizationRoleId: systemRow?.id ?? null,
        };
      }
      throw new BadRequestException("Organization role not found");
    }
    const donorRole = donorUserRoleForOrgRole({
      code: orgRole.code,
      cloneFromCode: orgRole.cloneFromCode,
    });
    this.assertAssignableMembershipRole(
      donorRole,
      orgRole.code,
      orgRole.cloneFromCode,
    );
    return {
      donorRole,
      organizationRoleId: orgRole.id,
    };
  }

  /**
   * Invite, access approval, restore, and invite accept must not mint an owner.
   * Ownership moves only through transfer-ownership.
   */
  private assertAssignableMembershipRole(
    donorRole: UserRole,
    code: string,
    cloneFromCode: string | null,
  ): void {
    if (
      donorRole === UserRole.OWNER ||
      code === UserRole.OWNER ||
      cloneFromCode === UserRole.OWNER
    ) {
      throw new ForbiddenException("CANNOT_ASSIGN_OWNER");
    }
  }

  async requestJoinByTaxId(
    userId: string,
    taxId: string,
    message?: string,
  ) {
    const normalized = taxId.trim();
    if (!normalized) {
      throw new BadRequestException("taxId required");
    }
    const org = await this.prisma.organization.findFirst({
      where: {
        taxIdBlindIndex: {
          in: blindIndexCandidatesForVoen(normalized),
        },
      },
    });
    if (!org) {
      throw new NotFoundException("Organization not found for this VÖEN");
    }
    const existing = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: { userId, organizationId: org.id },
      },
    });
    if (existing && !existing.deletedAt) {
      throw new ConflictException("Already a member of this organization");
    }
    const pending = await this.prisma.accessRequest.findFirst({
      where: {
        organizationId: org.id,
        requesterId: userId,
        status: AccessRequestStatus.PENDING,
        deletedAt: null,
      },
    });
    if (pending) {
      throw new ConflictException("Access request already pending");
    }
    return this.prisma.accessRequest.create({
      data: {
        organizationId: org.id,
        requesterId: userId,
        message: message?.trim() || null,
      },
    });
  }

  async listPendingAccessRequests(organizationId: string) {
    const rows = await this.prisma.accessRequest.findMany({
      where: {
        organizationId,
        status: AccessRequestStatus.PENDING,
        deletedAt: null,
      },
      orderBy: { createdAt: "asc" },
    });
    const requesterIds = [...new Set(rows.map((r) => r.requesterId))];
    const users =
      requesterIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: requesterIds } },
            select: { id: true, email: true },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.id, u]));
    return rows.map((r) => ({
      ...r,
      requester: userMap.get(r.requesterId) ?? null,
    }));
  }

  async decideAccessRequest(
    organizationId: string,
    requestId: string,
    actorUserId: string,
    _actorRole: UserRole,
    accept: boolean,
    assignRole: UserRole = UserRole.USER,
    organizationRoleCode?: string,
  ) {
    const req = await this.prisma.accessRequest.findFirst({
      where: { id: requestId, organizationId, deletedAt: null },
    });
    if (!req || req.status !== AccessRequestStatus.PENDING) {
      throw new NotFoundException("Request not found");
    }
    const resolved = await this.resolveMembershipRoleBinding(
      organizationId,
      organizationRoleCode,
      assignRole,
    );
    const prior = accept
      ? await this.prisma.organizationMembership.findUnique({
          where: {
            userId_organizationId: {
              userId: req.requesterId,
              organizationId,
            },
          },
        })
      : null;
    await this.prisma.$transaction(async (tx) => {
      if (accept) {
        await tx.organizationMembership.upsert({
          where: {
            userId_organizationId: {
              userId: req.requesterId,
              organizationId,
            },
          },
          create: {
            userId: req.requesterId,
            organizationId,
            role: resolved.donorRole,
            organizationRoleId: resolved.organizationRoleId,
          },
          update: {
            role: resolved.donorRole,
            organizationRoleId: resolved.organizationRoleId,
            deletedAt: null,
            deletedByUserId: null,
            deletedReason: null,
            deactivationSource: null,
          },
        });
        await appendMembershipEvent(tx, {
          organizationId,
          userId: req.requesterId,
          eventType: prior?.deletedAt
            ? OrganizationMembershipEventType.RESTORED
            : OrganizationMembershipEventType.JOINED,
          actorUserId,
          role: resolved.donorRole,
          previousRole: prior?.role ?? null,
          organizationRoleId: resolved.organizationRoleId,
          source: prior?.deactivationSource ?? null,
        });
        await tx.accessRequest.update({
          where: { id: requestId },
          data: {
            status: AccessRequestStatus.ACCEPTED,
            decidedAt: new Date(),
            decidedByUserId: actorUserId,
          },
        });
      } else {
        await tx.accessRequest.update({
          where: { id: requestId },
          data: {
            status: AccessRequestStatus.DECLINED,
            decidedAt: new Date(),
            decidedByUserId: actorUserId,
          },
        });
      }
    });
    return { ok: true, requestId, accepted: accept };
  }

  async transferOwnership(
    currentUserId: string,
    organizationId: string,
    newOwnerUserId: string,
  ) {
    if (newOwnerUserId === currentUserId) {
      throw new BadRequestException(
        "newOwnerUserId must differ from current user",
      );
    }
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
    });
    if (!org) throw new NotFoundException("Organization not found");
    if (org.ownerId !== currentUserId) {
      throw new ForbiddenException("Only the organization owner may transfer");
    }

    const security = await this.prisma.organizationSecurityState.findUnique({
      where: { organizationId },
    });
    if (
      security &&
      (security.mode === "DISPUTE" || security.mode === "ROLLBACK_IN_PROGRESS")
    ) {
      throw new ForbiddenException("Organization frozen due to ownership dispute");
    }

    const newMembership = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId: newOwnerUserId,
          organizationId,
        },
      },
    });
    if (!newMembership || newMembership.deletedAt) {
      throw new NotFoundException(
        "New owner must already be a member of this organization",
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.organization.update({
        where: { id: organizationId },
        data: { ownerId: newOwnerUserId },
      });
      await tx.organizationMembership.update({
        where: {
          userId_organizationId: {
            userId: currentUserId,
            organizationId,
          },
        },
        data: { role: UserRole.ADMIN },
      });
      await tx.organizationMembership.update({
        where: {
          userId_organizationId: {
            userId: newOwnerUserId,
            organizationId,
          },
        },
        data: { role: UserRole.OWNER },
      });
      await appendMembershipEvent(tx, {
        organizationId,
        userId: newOwnerUserId,
        eventType: OrganizationMembershipEventType.OWNERSHIP_TRANSFERRED,
        actorUserId: currentUserId,
        role: UserRole.OWNER,
        previousRole: newMembership.role,
        payload: { fromUserId: currentUserId },
      });
      await appendMembershipEvent(tx, {
        organizationId,
        userId: currentUserId,
        eventType: OrganizationMembershipEventType.ROLE_CHANGED,
        actorUserId: currentUserId,
        role: UserRole.ADMIN,
        previousRole: UserRole.OWNER,
      });
      if (newMembership.role !== UserRole.OWNER) {
        await appendMembershipEvent(tx, {
          organizationId,
          userId: newOwnerUserId,
          eventType: OrganizationMembershipEventType.ROLE_CHANGED,
          actorUserId: currentUserId,
          role: UserRole.OWNER,
          previousRole: newMembership.role,
        });
      }
    });

    return { organizationId, ownerId: newOwnerUserId };
  }

  async listDepartments(organizationId: string) {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, operatingMode: true },
    });
    if (!org) throw new NotFoundException("Organization not found");
    if (org.operatingMode === "DEPARTMENT") {
      throw new BadRequestException("Department orgs have no child departments");
    }

    const [departments, endpoints] = await Promise.all([
      this.prisma.organization.findMany({
        where: { parentOrgId: organizationId },
        select: {
          id: true,
          name: true,
          operatingMode: true,
          parentOrgId: true,
          revenueRouting: true,
          fiscalRouting: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.satelliteEndpoint.findMany({
        where: { organizationId },
        select: {
          satelliteKey: true,
          baseUrl: true,
          enabled: true,
          updatedAt: true,
        },
      }),
    ]);

    return { departments, satelliteEndpoints: endpoints };
  }

  /**
   * Invitations addressed to a user's email that are still pending. Used by the
   * onboarding screen so an invited accountant (with no company of their own)
   * can join without registering a new organization.
   */
  async listPendingInvitesForEmail(email: string) {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return [];
    const invites = await this.prisma.organizationInvite.findMany({
      where: {
        email: normalized,
        status: InviteStatus.PENDING,
        deletedAt: null,
      },
      orderBy: { createdAt: "desc" },
    });
    if (invites.length === 0) return [];
    const orgIds = [...new Set(invites.map((i) => i.organizationId))];
    const orgs = await this.prisma.organization.findMany({
      where: { id: { in: orgIds } },
      select: { id: true, name: true },
    });
    const orgName = new Map(orgs.map((o) => [o.id, o.name]));
    return invites.map((i) => ({
      id: i.id,
      organizationId: i.organizationId,
      organizationName: orgName.get(i.organizationId) ?? null,
      role: i.role,
      createdAt: i.createdAt,
    }));
  }

  /**
   * Accept an invitation addressed to the current user's email and create the
   * membership. Uses an optimistic PENDING->ACCEPTED guard so a double-click
   * cannot create two memberships.
   */
  async acceptInvite(userId: string, email: string, inviteId: string) {
    const normalized = email.trim().toLowerCase();
    const invitePeek = await this.prisma.organizationInvite.findFirst({
      where: { id: inviteId, email: normalized, deletedAt: null },
    });
    if (!invitePeek) {
      throw new NotFoundException("Invitation not found");
    }
    const resolved = await this.resolveMembershipRoleBinding(
      invitePeek.organizationId,
      invitePeek.organizationRoleCode ?? undefined,
      invitePeek.role,
    );
    const prior = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId: invitePeek.organizationId,
        },
      },
    });
    return this.prisma.$transaction(async (tx) => {
      const invite = await tx.organizationInvite.findFirst({
        where: { id: inviteId, email: normalized, deletedAt: null },
      });
      if (!invite) {
        throw new NotFoundException("Invitation not found");
      }
      if (invite.status !== InviteStatus.PENDING) {
        throw new ConflictException("Invitation is no longer pending");
      }
      const reserved = await tx.organizationInvite.updateMany({
        where: { id: invite.id, status: InviteStatus.PENDING },
        data: { status: InviteStatus.ACCEPTED, decidedAt: new Date() },
      });
      if (reserved.count === 0) {
        throw new ConflictException("Invitation is no longer pending");
      }
      await tx.organizationMembership.upsert({
        where: {
          userId_organizationId: {
            userId,
            organizationId: invite.organizationId,
          },
        },
        create: {
          userId,
          organizationId: invite.organizationId,
          role: resolved.donorRole,
          organizationRoleId: resolved.organizationRoleId,
        },
        update: {
          role: resolved.donorRole,
          organizationRoleId: resolved.organizationRoleId,
          deletedAt: null,
          deletedByUserId: null,
          deletedReason: null,
          deactivationSource: null,
        },
      });
      await appendMembershipEvent(tx, {
        organizationId: invite.organizationId,
        userId,
        eventType: prior?.deletedAt
          ? OrganizationMembershipEventType.RESTORED
          : OrganizationMembershipEventType.JOINED,
        actorUserId: invite.invitedByUserId,
        role: resolved.donorRole,
        previousRole: prior?.role ?? null,
        organizationRoleId: resolved.organizationRoleId,
        source: prior?.deactivationSource ?? null,
        payload: { inviteId: invite.id },
      });
      return { ok: true, organizationId: invite.organizationId };
    });
  }

  /** Active members of an organization with their user email + role. */
  async listMembers(organizationId: string) {
    const memberships = await this.prisma.organizationMembership.findMany({
      where: { organizationId, deletedAt: null },
      orderBy: { joinedAt: "asc" },
    });
    const userIds = [...new Set(memberships.map((m) => m.userId))];
    const users =
      userIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, email: true },
          })
        : [];
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { ownerId: true },
    });
    const userMap = new Map(users.map((u) => [u.id, u]));
    return memberships.map((m) => ({
      userId: m.userId,
      email: userMap.get(m.userId)?.email ?? null,
      role: m.role,
      isOwner: org?.ownerId === m.userId,
      joinedAt: m.joinedAt,
    }));
  }

  /** Pending invitations sent for an organization. */
  async listOrgInvites(organizationId: string) {
    return this.prisma.organizationInvite.findMany({
      where: {
        organizationId,
        status: InviteStatus.PENDING,
        deletedAt: null,
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, email: true, role: true, createdAt: true },
    });
  }

  /** Create (or reuse) a pending invitation for an email + role. */
  async createInvite(
    organizationId: string,
    invitedByUserId: string,
    email: string,
    role: UserRole,
    organizationRoleCode?: string,
  ) {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !normalized.includes("@")) {
      throw new BadRequestException("Valid email required");
    }
    const resolved = await this.resolveMembershipRoleBinding(
      organizationId,
      organizationRoleCode,
      role,
    );
    const existingMember = await this.prisma.organizationMembership.findFirst({
      where: {
        organizationId,
        deletedAt: null,
        user: { email: normalized },
      },
    });
    if (existingMember) {
      throw new ConflictException("User is already a member");
    }
    const pending = await this.prisma.organizationInvite.findFirst({
      where: {
        organizationId,
        email: normalized,
        status: InviteStatus.PENDING,
        deletedAt: null,
      },
    });
    const roleCode = organizationRoleCode?.trim() || resolved.donorRole;
    if (pending) {
      return this.prisma.organizationInvite.update({
        where: { id: pending.id },
        data: {
          role: resolved.donorRole,
          organizationRoleCode: roleCode,
          invitedByUserId,
        },
        select: {
          id: true,
          email: true,
          role: true,
          organizationRoleCode: true,
          createdAt: true,
        },
      });
    }
    const created = await this.prisma.organizationInvite.create({
      data: {
        organizationId,
        email: normalized,
        role: resolved.donorRole,
        organizationRoleCode: roleCode,
        invitedByUserId,
      },
      select: {
        id: true,
        email: true,
        role: true,
        organizationRoleCode: true,
        createdAt: true,
      },
    });
    const existingUser = await this.prisma.user.findUnique({
      where: { email: normalized },
      select: { id: true },
    });
    await appendMembershipEvent(this.prisma, {
      organizationId,
      userId: existingUser?.id ?? null,
      eventType: OrganizationMembershipEventType.INVITED,
      actorUserId: invitedByUserId,
      role: resolved.donorRole,
      organizationRoleId: null,
      inviteEmail: normalized,
      payload: { inviteId: created.id },
    });
    return created;
  }

  deactivateMember(
    organizationId: string,
    actorUserId: string,
    targetUserId: string,
    reason?: string,
  ) {
    return this.membershipAccess.deactivate({
      organizationId,
      actorUserId,
      targetUserId,
      reason,
      source: MembershipDeactivationSource.MANUAL,
    });
  }

  async restoreMember(
    organizationId: string,
    actorUserId: string,
    targetUserId: string,
    role?: UserRole,
    organizationRoleCode?: string,
  ) {
    const current = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: { userId: targetUserId, organizationId },
      },
    });
    if (!current || !current.deletedAt) {
      throw new NotFoundException("NOT_DEACTIVATED");
    }
    const resolved = await this.resolveMembershipRoleBinding(
      organizationId,
      organizationRoleCode ?? role ?? current.role,
      current.role,
    );
    return this.membershipAccess.restore({
      organizationId,
      actorUserId,
      targetUserId,
      donorRole: resolved.donorRole,
      organizationRoleId: resolved.organizationRoleId,
    });
  }

  listDeactivated(organizationId: string) {
    return this.membershipAccess.listDeactivated(organizationId);
  }

  listMemberHistory(organizationId: string, userId: string) {
    return this.membershipAccess.listHistory(organizationId, userId);
  }

  /** Soft-cancel a pending invitation. */
  async revokeInvite(organizationId: string, inviteId: string) {
    const invite = await this.prisma.organizationInvite.findFirst({
      where: { id: inviteId, organizationId, deletedAt: null },
    });
    if (!invite) {
      throw new NotFoundException("Invitation not found");
    }
    await this.prisma.organizationInvite.update({
      where: { id: invite.id },
      data: { status: InviteStatus.DECLINED, deletedAt: new Date() },
    });
    return { ok: true };
  }
}
