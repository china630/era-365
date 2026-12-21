import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { SATELLITE_STAFF_DEACTIVATED } from "@era/contracts";
import {
  MembershipDeactivationSource,
  OrganizationMembershipEventType,
  Prisma,
  RoleBindingStatus,
  UserRole,
} from "@era365/database";
import { randomUUID } from "crypto";
import { createChainedAuditLog } from "../audit/audit-chain";
import { ControlPlanePrismaService } from "../prisma/control-plane-prisma.service";
import { SatelliteEventsService } from "../satellite-events/satellite-events.service";
import { appendMembershipEvent } from "./membership-history";
import { staffCodeFromEmployment } from "../platform/workforce/workforce-staff-login";

const REASON_MAX = 500;

export type DeactivateMembershipInput = {
  organizationId: string;
  targetUserId: string;
  actorUserId: string;
  source: MembershipDeactivationSource;
  reason?: string | null;
  /** Workforce terminate already revoked bindings and emitted STAFF_DEACTIVATED. */
  revokeSatellites?: boolean;
};

@Injectable()
export class MembershipAccessService {
  constructor(
    private readonly prisma: ControlPlanePrismaService,
    private readonly satelliteEvents: SatelliteEventsService,
  ) {}

  async listDeactivated(organizationId: string) {
    const rows = await this.prisma.organizationMembership.findMany({
      where: { organizationId, deletedAt: { not: null } },
      orderBy: { deletedAt: "desc" },
    });
    const userIds = [
      ...new Set(
        rows.flatMap((row) =>
          [row.userId, row.deletedByUserId].filter((id): id is string => !!id),
        ),
      ),
    ];
    const users = await this.usersById(userIds);
    return rows.map((row) => ({
      userId: row.userId,
      email: users.get(row.userId)?.email ?? null,
      role: row.role,
      deletedAt: row.deletedAt,
      deletedByUserId: row.deletedByUserId,
      deletedByEmail: row.deletedByUserId
        ? (users.get(row.deletedByUserId)?.email ?? null)
        : null,
      reason: row.deletedReason,
      source: row.deactivationSource,
    }));
  }

  async listHistory(organizationId: string, userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    const employments = await this.prisma.workforceEmployment.findMany({
      where: { organizationId, platformUserId: userId },
      select: { id: true },
    });
    const employmentIds = employments.map((row) => row.id);
    const or: Prisma.OrganizationMembershipEventWhereInput[] = [{ userId }];
    if (user?.email) {
      or.push({ inviteEmail: user.email.toLowerCase() });
    }
    for (const employmentId of employmentIds) {
      or.push({
        payload: { path: ["employmentId"], equals: employmentId },
      });
    }
    const events = await this.prisma.organizationMembershipEvent.findMany({
      where: { organizationId, OR: or },
      orderBy: { createdAt: "asc" },
    });
    const actorIds = [
      ...new Set(
        events
          .map((event) => event.actorUserId)
          .filter((id): id is string => !!id),
      ),
    ];
    const actors = await this.usersById(actorIds);
    return events.map((event) => ({
      id: event.id,
      eventType: event.eventType,
      createdAt: event.createdAt,
      actorUserId: event.actorUserId,
      actorEmail: event.actorUserId
        ? (actors.get(event.actorUserId)?.email ?? null)
        : null,
      role: event.role,
      previousRole: event.previousRole,
      source: event.source,
      reason: event.reason,
      payload: event.payload,
    }));
  }

  /**
   * Workforce terminate calls this before it mutates the employment.
   * The owner stays a member until ownership is transferred.
   */
  async assertWorkforceDeactivationAllowed(
    organizationId: string,
    platformUserId: string | null,
  ): Promise<void> {
    if (!platformUserId) return;
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { ownerId: true },
    });
    if (org?.ownerId === platformUserId) {
      throw new BadRequestException("CANNOT_TERMINATE_OWNER_MEMBERSHIP");
    }
    const membership = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId: platformUserId,
          organizationId,
        },
      },
      select: { role: true, deletedAt: true },
    });
    if (
      membership &&
      !membership.deletedAt &&
      membership.role === UserRole.OWNER
    ) {
      throw new BadRequestException("CANNOT_TERMINATE_OWNER_MEMBERSHIP");
    }
  }

  async deactivate(input: DeactivateMembershipInput) {
    const reason = this.cleanReason(input.reason);
    const org = await this.prisma.organization.findUnique({
      where: { id: input.organizationId },
      select: { id: true, ownerId: true },
    });
    if (!org) throw new NotFoundException("Organization not found");

    if (
      input.source === MembershipDeactivationSource.MANUAL &&
      input.actorUserId === input.targetUserId
    ) {
      throw new ForbiddenException("CANNOT_DEACTIVATE_SELF");
    }
    if (org.ownerId === input.targetUserId) {
      throw new ForbiddenException("CANNOT_DEACTIVATE_OWNER");
    }

    const membership = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId: input.targetUserId,
          organizationId: input.organizationId,
        },
      },
    });
    if (!membership) {
      if (input.source === MembershipDeactivationSource.WORKFORCE_TERMINATION) {
        return {
          ok: true as const,
          alreadyDeactivated: false as const,
          skipped: true as const,
        };
      }
      throw new NotFoundException("MEMBER_NOT_FOUND");
    }
    if (membership.deletedAt) {
      if (
        input.source === MembershipDeactivationSource.WORKFORCE_TERMINATION &&
        membership.deactivationSource !==
          MembershipDeactivationSource.WORKFORCE_TERMINATION
      ) {
        await this.prisma.organizationMembership.update({
          where: {
            userId_organizationId: {
              userId: input.targetUserId,
              organizationId: input.organizationId,
            },
          },
          data: {
            deactivationSource: MembershipDeactivationSource.WORKFORCE_TERMINATION,
            deletedByUserId: input.actorUserId,
            deletedReason: reason ?? membership.deletedReason,
          },
        });
        await appendMembershipEvent(this.prisma, {
          organizationId: input.organizationId,
          userId: input.targetUserId,
          eventType: OrganizationMembershipEventType.DEACTIVATED,
          actorUserId: input.actorUserId,
          role: membership.role,
          organizationRoleId: membership.organizationRoleId,
          source: MembershipDeactivationSource.WORKFORCE_TERMINATION,
          reason: reason ?? membership.deletedReason,
          payload: { sourceUpdated: true },
        });
      }
      return { ok: true as const, alreadyDeactivated: true as const };
    }
    if (membership.role === UserRole.OWNER) {
      throw new ForbiddenException("CANNOT_DEACTIVATE_OWNER");
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.organizationMembership.update({
        where: {
          userId_organizationId: {
            userId: input.targetUserId,
            organizationId: input.organizationId,
          },
        },
        data: {
          deletedAt: now,
          deletedByUserId: input.actorUserId,
          deletedReason: reason,
          deactivationSource: input.source,
          isHome: false,
        },
      });
      await appendMembershipEvent(tx, {
        organizationId: input.organizationId,
        userId: input.targetUserId,
        eventType: OrganizationMembershipEventType.DEACTIVATED,
        actorUserId: input.actorUserId,
        role: membership.role,
        organizationRoleId: membership.organizationRoleId,
        source: input.source,
        reason,
        createdAt: now,
      });
      await createChainedAuditLog(tx, {
        organizationId: input.organizationId,
        userId: input.actorUserId,
        entityType: "ORGANIZATION_MEMBERSHIP",
        entityId: input.targetUserId,
        action: "MEMBERSHIP_DEACTIVATED",
        oldValues: { deletedAt: null, role: membership.role },
        newValues: {
          deletedAt: now.toISOString(),
          source: input.source,
          reason,
        },
        createdAt: now,
      });
    });

    if (input.revokeSatellites !== false) {
      await this.revokeSatelliteAccess({
        organizationId: input.organizationId,
        targetUserId: input.targetUserId,
        actorUserId: input.actorUserId,
      });
    }

    return { ok: true as const, alreadyDeactivated: false as const };
  }

  async restore(input: {
    organizationId: string;
    targetUserId: string;
    actorUserId: string;
    donorRole: UserRole;
    organizationRoleId: string | null;
  }) {
    const membership = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: {
          userId: input.targetUserId,
          organizationId: input.organizationId,
        },
      },
    });
    const deactivatedAt = membership?.deletedAt ?? null;
    if (!membership || !deactivatedAt) {
      throw new NotFoundException("NOT_DEACTIVATED");
    }
    const previousRole = membership.role;
    const source = membership.deactivationSource;
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.organizationMembership.update({
        where: {
          userId_organizationId: {
            userId: input.targetUserId,
            organizationId: input.organizationId,
          },
        },
        data: {
          deletedAt: null,
          deletedByUserId: null,
          deletedReason: null,
          deactivationSource: null,
          role: input.donorRole,
          organizationRoleId: input.organizationRoleId,
        },
      });
      await appendMembershipEvent(tx, {
        organizationId: input.organizationId,
        userId: input.targetUserId,
        eventType: OrganizationMembershipEventType.RESTORED,
        actorUserId: input.actorUserId,
        role: input.donorRole,
        previousRole,
        organizationRoleId: input.organizationRoleId,
        source,
        payload: {
          employmentRemainsTerminated:
            source === MembershipDeactivationSource.WORKFORCE_TERMINATION,
        },
        createdAt: now,
      });
      if (previousRole !== input.donorRole) {
        await appendMembershipEvent(tx, {
          organizationId: input.organizationId,
          userId: input.targetUserId,
          eventType: OrganizationMembershipEventType.ROLE_CHANGED,
          actorUserId: input.actorUserId,
          role: input.donorRole,
          previousRole,
          organizationRoleId: input.organizationRoleId,
          createdAt: new Date(now.getTime() + 1),
        });
      }
      await createChainedAuditLog(tx, {
        organizationId: input.organizationId,
        userId: input.actorUserId,
        entityType: "ORGANIZATION_MEMBERSHIP",
        entityId: input.targetUserId,
        action: "MEMBERSHIP_RESTORED",
        oldValues: {
          deletedAt: deactivatedAt.toISOString(),
          role: previousRole,
          source,
        },
        newValues: {
          deletedAt: null,
          role: input.donorRole,
        },
        createdAt: now,
      });
    });
    return {
      ok: true as const,
      role: input.donorRole,
      previousSource: source,
      employmentRemainsTerminated:
        source === MembershipDeactivationSource.WORKFORCE_TERMINATION,
    };
  }

  async recordBinding(input: {
    organizationId: string;
    employmentId: string;
    platformUserId?: string | null;
    actorUserId?: string | null;
    eventType:
      | typeof OrganizationMembershipEventType.ROLE_BINDING_GRANTED
      | typeof OrganizationMembershipEventType.ROLE_BINDING_REVOKED;
    satelliteKey: string;
    satelliteRole: string;
    roleBindingId: string;
  }): Promise<void> {
    await appendMembershipEvent(this.prisma, {
      organizationId: input.organizationId,
      userId: input.platformUserId ?? null,
      eventType: input.eventType,
      actorUserId: input.actorUserId ?? null,
      payload: {
        employmentId: input.employmentId,
        roleBindingId: input.roleBindingId,
        satelliteKey: input.satelliteKey,
        satelliteRole: input.satelliteRole,
      },
    });
  }

  private cleanReason(reason: string | null | undefined): string | null {
    const trimmed = reason?.trim() ?? "";
    if (!trimmed) return null;
    if (trimmed.length > REASON_MAX) {
      throw new BadRequestException("Reason is too long");
    }
    return trimmed;
  }

  private async usersById(ids: string[]) {
    if (ids.length === 0) return new Map<string, { email: string }>();
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, email: true },
    });
    return new Map(users.map((user) => [user.id, user]));
  }

  /**
   * Revoke org-scoped satellite staff access. Employment status is unchanged.
   * Other organizations of the same user are not queried.
   */
  private async revokeSatelliteAccess(input: {
    organizationId: string;
    targetUserId: string;
    actorUserId: string;
  }): Promise<void> {
    const link = await this.prisma.orgUnitCommercialLink.findUnique({
      where: { organizationId: input.organizationId },
      select: {
        workforceScope: { select: { anchorOrganizationId: true } },
      },
    });
    const eventOrganizationId =
      link?.workforceScope.anchorOrganizationId ?? input.organizationId;
    const employments = await this.prisma.workforceEmployment.findMany({
      where: {
        organizationId: input.organizationId,
        platformUserId: input.targetUserId,
      },
      select: {
        id: true,
        globalPersonId: true,
        financeEmployeeId: true,
      },
    });
    for (const employment of employments) {
      const bindings = await this.prisma.workforceRoleBinding.findMany({
        where: {
          employmentId: employment.id,
          status: RoleBindingStatus.ACTIVE,
        },
      });
      if (bindings.length === 0) continue;
      await this.prisma.workforceRoleBinding.updateMany({
        where: {
          employmentId: employment.id,
          status: RoleBindingStatus.ACTIVE,
        },
        data: { status: RoleBindingStatus.REVOKED },
      });
      await this.prisma.workforceManualGrant.updateMany({
        where: { employmentId: employment.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      for (const binding of bindings) {
        if (!binding.satelliteUserId) {
          await this.prisma.workforceRoleBinding.update({
            where: { id: binding.id },
            data: {
              provisionState: "FAILED",
              lastProvisionError: "MISSING_SATELLITE_USER_ID",
              lastProvisionAt: new Date(),
            },
          });
        }
        await this.satelliteEvents.enqueue({
          type: SATELLITE_STAFF_DEACTIVATED,
          organizationId: eventOrganizationId,
          correlationId: randomUUID(),
          occurredAt: new Date().toISOString(),
          globalPersonId: employment.globalPersonId,
          payload: {
            cpEmploymentId: employment.id,
            ...(employment.financeEmployeeId
              ? { financeEmployeeId: employment.financeEmployeeId }
              : {}),
            satelliteKey: binding.satelliteKey,
            staffCode: staffCodeFromEmployment(employment.id),
            roleBindingId: binding.id,
            ...(binding.satelliteUserId
              ? { satelliteUserId: binding.satelliteUserId }
              : {}),
          },
        });
        await this.recordBinding({
          organizationId: input.organizationId,
          employmentId: employment.id,
          platformUserId: input.targetUserId,
          actorUserId: input.actorUserId,
          eventType: OrganizationMembershipEventType.ROLE_BINDING_REVOKED,
          satelliteKey: binding.satelliteKey,
          satelliteRole: binding.satelliteRole,
          roleBindingId: binding.id,
        });
      }
    }
  }
}
