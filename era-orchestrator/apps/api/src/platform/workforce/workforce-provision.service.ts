import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  forwardRef,
} from "@nestjs/common";
import {
  SATELLITE_STAFF_DEACTIVATED,
  SATELLITE_STAFF_PROVISIONED,
  WORKFORCE_EMPLOYMENT_HIRED,
  WORKFORCE_EMPLOYMENT_TERMINATED,
  WORKFORCE_OPERATIONAL_SATELLITE_KEYS,
} from "@era/contracts";
import {
  RoleBindingSource,
  RoleBindingStatus,
  WorkforceEmploymentStatus,
  WorkforcePersonnelOrderType,
  OrganizationMembershipEventType,
  MembershipDeactivationSource,
} from "@era365/database";
import { todayBakuYmd } from "@era/satellite-kit/time";
import { randomUUID } from "crypto";
import { MdmService } from "../../mdm/mdm.service";
import { composePersonFullName } from "../../mdm/mdm-person-name";
import { PrismaService } from "../../prisma/prisma.service";
import { SatelliteEventsService } from "../../satellite-events/satellite-events.service";
import { SubscriptionAccessService } from "../../subscription/subscription-access.service";
import { WorkforceAuditService } from "./workforce-audit.service";
import { WorkforceEntitlementService } from "./workforce-entitlement.service";
import { WorkforcePersonnelOrdersService } from "./workforce-personnel-orders.service";
import { WorkforcePositionsService } from "./workforce-positions.service";
import { WorkforceRoleTemplateService } from "./workforce-role-template.service";
import { WorkforceRosterCache } from "./workforce-roster-cache";
import { WorkforceScopeService } from "./workforce-scope.service";
import { WorkforceSeatService } from "./workforce-seat.service";
import { MembershipAccessService } from "../../organization/membership-access.service";
import { AuthService } from "../../auth/auth.service";
import { filterEntitledSatellites, shouldAllocateNewSeat } from "./workforce-satellite-keys";
import {
  assertSatelliteLoginAvailable,
  normalizeSatelliteStaffLogin,
  normalizeNewSatelliteStaffPin,
  resolveSatelliteStaffLogin,
  requireSatelliteStaffPinHash,
  staffCodeFromEmployment,
} from "./workforce-staff-login";
import {
  assertPlatformStaffReadyForSatelliteRole,
  normalizeSatelliteStaffCredentialPassword,
} from "./workforce-satellite-credential-gate";

function parseDateOnly(iso: string): Date {
  const d = iso.slice(0, 10);
  return new Date(`${d}T00:00:00.000Z`);
}

function provisionDisplayName(
  profile: {
    fullName?: string | null;
    firstName?: string | null;
    middleName?: string | null;
    lastName?: string | null;
  },
  fallbackId: string,
): string {
  const composed = composePersonFullName(
    profile.firstName,
    profile.middleName,
    profile.lastName,
  );
  return (
    composed ||
    (typeof profile.fullName === "string" && profile.fullName.trim()) ||
    fallbackId.slice(0, 8)
  );
}

@Injectable()
export class WorkforceProvisionService {
  private readonly logger = new Logger(WorkforceProvisionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mdm: MdmService,
    private readonly entitlement: WorkforceEntitlementService,
    private readonly scope: WorkforceScopeService,
    private readonly positions: WorkforcePositionsService,
    private readonly templates: WorkforceRoleTemplateService,
    private readonly seats: WorkforceSeatService,
    private readonly audit: WorkforceAuditService,
    private readonly satelliteEvents: SatelliteEventsService,
    private readonly subscriptionAccess: SubscriptionAccessService,
    @Inject(forwardRef(() => WorkforcePersonnelOrdersService))
    private readonly personnelOrders: WorkforcePersonnelOrdersService,
    private readonly authService: AuthService,
    @Optional() private readonly rosterCache?: WorkforceRosterCache,
    @Optional()
    @Inject(forwardRef(() => MembershipAccessService))
    private readonly membershipAccess?: MembershipAccessService,
  ) {}

  async hire(
    organizationId: string,
    actorUserId: string,
    dto: {
      globalPersonId: string;
      hireDate: string;
      orgUnitId: string;
      positionId: string;
      satelliteKeys?: string[];
      pin?: string;
      login?: string;
      commercialOrganizationId?: string;
      managerEmploymentId?: string | null;
      matrixManagerEmploymentId?: string | null;
    },
  ) {
    await this.entitlement.assertWorkforceHub(organizationId);
    const link = await this.scope.resolveScopeForCommercialOrg(organizationId);
    const globalPersonId = dto.globalPersonId.trim();
    const profile = await this.mdm.getPersonOpsProfile(globalPersonId, organizationId);
    const fullName = provisionDisplayName(profile, globalPersonId);

    await this.mdm.ensureWorkforceAccessGrant(globalPersonId, organizationId);

    const unit = await this.prisma.orgUnit.findFirst({
      where: {
        id: dto.orgUnitId,
        workforceScopeId: link.workforceScopeId,
        status: "ACTIVE",
      },
    });
    if (!unit) throw new BadRequestException("Invalid orgUnitId");

    await this.positions.assertSlotAvailable(dto.positionId);

    const position = await this.prisma.workforcePosition.findUnique({
      where: { id: dto.positionId },
      include: { orgUnit: true },
    });
    if (!position) throw new NotFoundException("Position not found");

    for (const mid of [dto.managerEmploymentId, dto.matrixManagerEmploymentId]) {
      if (!mid) continue;
      const other = await this.prisma.workforceEmployment.findFirst({
        where: {
          id: mid,
          organizationId,
          status: WorkforceEmploymentStatus.ACTIVE,
        },
        select: { id: true },
      });
      if (!other) {
        throw new BadRequestException("Manager employment not found in organization");
      }
    }

    const entitledKeys = await this.resolveEntitledSatellites(
      organizationId,
      dto.satelliteKeys,
    );
    const existingSeat = await this.prisma.workforceSeatAllocation.findFirst({
      where: {
        workforceScopeId: link.workforceScopeId,
        globalPersonId,
        status: RoleBindingStatus.ACTIVE,
      },
    });
    const needsNewSeat = shouldAllocateNewSeat(entitledKeys, Boolean(existingSeat));
    if (needsNewSeat) {
      try {
        await this.seats.assertSeatAvailable(
          link.workforceScopeId,
          globalPersonId,
          organizationId,
        );
      } catch (err) {
        await this.audit.log({
          organizationId,
          workforceScopeId: link.workforceScopeId,
          actorUserId,
          action: "SEAT_DENY",
          entityType: "EMPLOYMENT",
          entityId: globalPersonId,
          globalPersonId,
          payload: {
            code:
              err instanceof BadRequestException
                ? (err.getResponse() as { code?: string })?.code
                : "WORKFORCE_SEATS_FULL",
          },
        });
        throw err;
      }
    }

    const hireDate = parseDateOnly(dto.hireDate);
    const employment = await this.prisma.$transaction(async (tx) => {
      const row = await tx.workforceEmployment.create({
        data: {
          organizationId,
          workforceScopeId: link.workforceScopeId,
          orgUnitId: dto.orgUnitId,
          positionId: dto.positionId,
          globalPersonId,
          hireDate,
          status: WorkforceEmploymentStatus.ACTIVE,
          commercialOrganizationId:
            dto.commercialOrganizationId?.trim() || organizationId,
          ...(dto.managerEmploymentId
            ? { managerEmploymentId: dto.managerEmploymentId }
            : {}),
          ...(dto.matrixManagerEmploymentId
            ? { matrixManagerEmploymentId: dto.matrixManagerEmploymentId }
            : {}),
        },
        include: { orgUnit: true, position: true },
      });
      const resolvedLogin = resolveSatelliteStaffLogin(row.id, null, dto.login);
      let pinHash: string | null = null;
      if (entitledKeys.length > 0) {
        pinHash = await requireSatelliteStaffPinHash({
          pinOverride: dto.pin,
        });
      } else {
        const optionalPin = normalizeNewSatelliteStaffPin(dto.pin ?? undefined);
        if (optionalPin) {
          pinHash = await requireSatelliteStaffPinHash({
            pinOverride: optionalPin,
          });
        }
      }
      await assertSatelliteLoginAvailable(tx, organizationId, resolvedLogin);
      await tx.workforceEmployment.update({
        where: { id: row.id },
        data: {
          satelliteStaffLogin: resolvedLogin,
          satelliteStaffPinHash: pinHash,
          satelliteStaffPin: null,
        },
      });
      if (needsNewSeat) {
        await this.seats.allocateSeat(
          link.workforceScopeId,
          globalPersonId,
          row.id,
          tx,
        );
      }
      return {
        ...row,
        satelliteStaffLogin: resolvedLogin,
        satelliteStaffPinHash: pinHash,
        satelliteStaffPin: null as string | null,
      };
    });

    if (employment.satelliteStaffLogin && employment.satelliteStaffPinHash) {
      const hirePhone = await this.mdm.getPersonPhoneForStaffAlias(
        globalPersonId,
        organizationId,
      );
      const sync = await this.authService.syncPlatformStaffFromEmployment({
        employmentId: employment.id,
        organizationId,
        login: employment.satelliteStaffLogin,
        phone: hirePhone,
        pinHash: employment.satelliteStaffPinHash,
      });
      if (sync.conflicts.length > 0) {
        this.logger.warn(
          `staff credential sync conflicts employment=${employment.id}: ${sync.conflicts.join("; ")}`,
        );
      }
      (employment as { platformUserId?: string | null }).platformUserId =
        sync.platformUserId;
    }

    const bindings = [];
    for (const satelliteKey of entitledKeys) {
      const satelliteRole = await this.templates.resolveRole(
        dto.positionId,
        satelliteKey,
        organizationId,
      );
      const binding = await this.prisma.workforceRoleBinding.create({
        data: {
          employmentId: employment.id,
          satelliteKey,
          satelliteRole,
          source: RoleBindingSource.HIRE_DEFAULT,
          status: RoleBindingStatus.ACTIVE,
        },
      });
      bindings.push(binding);
      await this.noteRoleBinding({
        organizationId,
        employmentId: employment.id,
        platformUserId: employment.platformUserId,
        actorUserId,
        eventType: OrganizationMembershipEventType.ROLE_BINDING_GRANTED,
        satelliteKey,
        satelliteRole,
        roleBindingId: binding.id,
      });
      await this.emitProvisioned({
        organizationId: link.workforceScope.anchorOrganizationId,
        globalPersonId,
        employment,
        binding,
        fullName,
        pin: dto.pin,
        login: dto.login,
        position,
      });
    }

    await this.audit.log({
      organizationId,
      workforceScopeId: link.workforceScopeId,
      actorUserId,
      action: "HIRE",
      entityType: "EMPLOYMENT",
      entityId: employment.id,
      globalPersonId,
      cpEmploymentId: employment.id,
      payload: { satelliteKeys: entitledKeys, globalPersonId },
    });

    await this.satelliteEvents.enqueue({
      type: WORKFORCE_EMPLOYMENT_HIRED,
      organizationId: link.workforceScope.anchorOrganizationId,
      correlationId: `${employment.id}:HIRED:${Date.now()}`,
      occurredAt: new Date().toISOString(),
      globalPersonId,
      payload: {
        cpEmploymentId: employment.id,
        organizationId: link.workforceScope.anchorOrganizationId,
        globalPersonId,
        orgUnitId: dto.orgUnitId,
        positionId: dto.positionId,
        hireDate: dto.hireDate.slice(0, 10),
        fullName,
        positionTitle: position.name,
        orgUnitName: unit.name,
      },
    });

    let personnelOrder = null;
    try {
      personnelOrder = await this.personnelOrders.ensureDraftForMutation({
        organizationId,
        actorUserId,
        employmentId: employment.id,
        type: WorkforcePersonnelOrderType.HIRE,
        effectiveDate: dto.hireDate.slice(0, 10),
      });
    } catch (err) {
      // Best-effort: hire must not fail if DRAFT order cannot be created.
      console.warn(
        `[workforce] ensureDraft HIRE failed for ${employment.id}:`,
        err instanceof Error ? err.message : err,
      );
    }

    await this.rosterCache?.forgetOrganization(organizationId);
    return {
      employment,
      bindings,
      personnelOrder: toPersonnelOrderRef(personnelOrder),
    };
  }

  async terminate(organizationId: string, employmentId: string, actorUserId: string) {
    const employment = await this.prisma.workforceEmployment.findFirst({
      where: { id: employmentId, organizationId },
      include: { orgUnit: true, position: true },
    });
    if (!employment) throw new NotFoundException("Employment not found");
    await this.membershipAccess?.assertWorkforceDeactivationAllowed(
      organizationId,
      employment.platformUserId,
    );
    await this.personnelOrders.assertTerminateAllowed(organizationId, employmentId);
    let personnelOrder = null;
    try {
      personnelOrder = await this.personnelOrders.ensureDraftForMutation({
        organizationId,
        actorUserId,
        employmentId,
        type: WorkforcePersonnelOrderType.TERMINATE,
        effectiveDate: todayBakuYmd(),
      });
    } catch (err) {
      console.warn(
        `[workforce] ensureDraft TERMINATE failed for ${employmentId}:`,
        err instanceof Error ? err.message : err,
      );
    }
    const link = await this.scope.resolveScopeForCommercialOrg(organizationId);

    const bindings = await this.prisma.workforceRoleBinding.findMany({
      where: { employmentId, status: RoleBindingStatus.ACTIVE },
    });

    await this.prisma.workforceEmployment.update({
      where: { id: employmentId },
      data: { status: WorkforceEmploymentStatus.TERMINATED },
    });
    await this.seats.releaseSeat(employmentId);
    await this.prisma.workforceRoleBinding.updateMany({
      where: { employmentId, status: RoleBindingStatus.ACTIVE },
      data: { status: RoleBindingStatus.REVOKED },
    });
    await this.prisma.workforceManualGrant.updateMany({
      where: { employmentId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const staffCode = staffCodeFromEmployment(employmentId);
    for (const b of bindings) {
      await this.noteRoleBinding({
        organizationId,
        employmentId,
        platformUserId: employment.platformUserId,
        actorUserId,
        eventType: OrganizationMembershipEventType.ROLE_BINDING_REVOKED,
        satelliteKey: b.satelliteKey,
        satelliteRole: b.satelliteRole,
        roleBindingId: b.id,
      });
      if (!b.satelliteUserId) {
        await this.prisma.workforceRoleBinding.update({
          where: { id: b.id },
          data: {
            provisionState: "FAILED",
            lastProvisionError: "MISSING_SATELLITE_USER_ID",
            lastProvisionAt: new Date(),
          },
        });
      }
      await this.satelliteEvents.enqueue({
        type: SATELLITE_STAFF_DEACTIVATED,
        organizationId: link.workforceScope.anchorOrganizationId,
        correlationId: randomUUID(),
        occurredAt: new Date().toISOString(),
        globalPersonId: employment.globalPersonId,
        payload: {
          cpEmploymentId: employmentId,
          ...(employment.financeEmployeeId
            ? { financeEmployeeId: employment.financeEmployeeId }
            : {}),
          satelliteKey: b.satelliteKey,
          staffCode,
          roleBindingId: b.id,
          ...(b.satelliteUserId ? { satelliteUserId: b.satelliteUserId } : {}),
        },
      });
    }

    await this.satelliteEvents.enqueue({
      type: WORKFORCE_EMPLOYMENT_TERMINATED,
      organizationId: link.workforceScope.anchorOrganizationId,
      correlationId: `${employmentId}:TERMINATED:${Date.now()}`,
      occurredAt: new Date().toISOString(),
      globalPersonId: employment.globalPersonId,
      payload: {
        cpEmploymentId: employmentId,
        organizationId: link.workforceScope.anchorOrganizationId,
        globalPersonId: employment.globalPersonId,
        ...(employment.financeEmployeeId
          ? { financeEmployeeId: employment.financeEmployeeId }
          : {}),
      },
    });

    await this.audit.log({
      organizationId,
      actorUserId,
      action: "TERMINATE",
      entityType: "EMPLOYMENT",
      entityId: employmentId,
      globalPersonId: employment.globalPersonId,
      cpEmploymentId: employmentId,
      workforceScopeId: link.workforceScopeId,
    });

    if (employment.platformUserId) {
      await this.membershipAccess?.deactivate({
        organizationId,
        targetUserId: employment.platformUserId,
        actorUserId,
        source: MembershipDeactivationSource.WORKFORCE_TERMINATION,
        reason: "workforce termination",
        revokeSatellites: false,
      });
    }

    await this.rosterCache?.forgetOrganization(organizationId);
    return { ok: true, personnelOrder: toPersonnelOrderRef(personnelOrder) };
  }

  noteRoleBinding(input: {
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
    if (!this.membershipAccess) return Promise.resolve();
    return this.membershipAccess.recordBinding(input);
  }

  async reprovision(
    organizationId: string,
    employmentId: string,
    actorUserId: string,
    opts?: { login?: string; pin?: string; satelliteKeys?: string[] },
  ) {
    const employment = await this.prisma.workforceEmployment.findFirst({
      where: { id: employmentId, organizationId, status: WorkforceEmploymentStatus.ACTIVE },
      include: { orgUnit: true, position: true },
    });
    if (!employment) throw new NotFoundException("Active employment not found");

    if (opts?.satelliteKeys !== undefined) {
      await this.syncSatelliteAccess(
        organizationId,
        actorUserId,
        employment,
        opts.satelliteKeys,
      );
    }

    await this.healOrphanManualGrantBindings(employmentId);

    const bindings = await this.prisma.workforceRoleBinding.findMany({
      where: { employmentId, status: RoleBindingStatus.ACTIVE },
    });
    // Enum declaration order is TEMPLATE → MANUAL_GRANT → HIRE_DEFAULT.
    // Fan-out must end on MANUAL_GRANT so a grant role is not overwritten by hire-default.
    bindings.sort((a, b) => {
      const rank = (source: string) =>
        source === RoleBindingSource.MANUAL_GRANT ? 1 : 0;
      const bySource = rank(a.source) - rank(b.source);
      if (bySource !== 0) return bySource;
      const aAt = a.updatedAt?.getTime() ?? 0;
      const bAt = b.updatedAt?.getTime() ?? 0;
      return aAt - bAt;
    });

    const loginOverride = normalizeSatelliteStaffLogin(opts?.login);
    const pinOverride = normalizeSatelliteStaffCredentialPassword(opts?.pin);
    if ((loginOverride || pinOverride) && bindings.length === 0) {
      if (opts?.satelliteKeys === undefined) {
        throw new BadRequestException({
          code: "LOGIN_REQUIRES_BINDING",
          message: "Cannot save satellite login without an active role binding",
        });
      }
    }

    const saveLogin = bindings.length > 0 && Boolean(loginOverride || pinOverride);
    let cpSaved = false;
    let freshPinHash: string | undefined;
    if (saveLogin) {
      if (loginOverride) {
        await assertSatelliteLoginAvailable(
          this.prisma,
          organizationId,
          loginOverride,
          employmentId,
        );
      }
      if (pinOverride) {
        freshPinHash = await requireSatelliteStaffPinHash({
          pinOverride,
        });
      }
      await this.prisma.workforceEmployment.update({
        where: { id: employmentId },
        data: {
          ...(loginOverride ? { satelliteStaffLogin: loginOverride } : {}),
          ...(freshPinHash
            ? {
                satelliteStaffPinHash: freshPinHash,
                satelliteStaffPin: null,
              }
            : {}),
        },
      });
      employment.satelliteStaffLogin =
        loginOverride ?? employment.satelliteStaffLogin;
      if (freshPinHash) {
        (employment as { satelliteStaffPinHash?: string | null }).satelliteStaffPinHash =
          freshPinHash;
        employment.satelliteStaffPin = null;
      }
      cpSaved = true;
      if (employment.satelliteStaffLogin && freshPinHash) {
        const personPhone = await this.mdm.getPersonPhoneForStaffAlias(
          employment.globalPersonId,
          organizationId,
        );
        const sync = await this.authService.syncPlatformStaffFromEmployment({
          employmentId: employment.id,
          organizationId,
          login: employment.satelliteStaffLogin,
          phone: personPhone || null,
          pinHash: freshPinHash,
        });
        if (sync.conflicts.length > 0) {
          this.logger.warn(
            `staff credential sync conflicts employment=${employmentId}: ${sync.conflicts.join("; ")}`,
          );
        }
        if (sync.platformUserId) {
          await this.prisma.workforceEmployment.update({
            where: { id: employmentId },
            data: { platformUserId: sync.platformUserId },
          });
          employment.platformUserId = sync.platformUserId;
        }
      }
    }

    const link = await this.scope.resolveScopeForCommercialOrg(organizationId);
    const profile = await this.mdm.getPersonOpsProfile(
      employment.globalPersonId,
      organizationId,
    );
    const fullName = provisionDisplayName(profile, employment.globalPersonId);

    const fanoutExisting =
      opts?.satelliteKeys === undefined || saveLogin;
    if (fanoutExisting) {
      for (const binding of bindings) {
        await this.emitProvisioned({
          organizationId: link.workforceScope.anchorOrganizationId,
          globalPersonId: employment.globalPersonId,
          employment,
          binding,
          fullName,
          position: employment.position,
          pin: pinOverride,
        });
      }
    }
    await this.audit.log({
      organizationId,
      actorUserId,
      action: "REPROVISION",
      entityType: "EMPLOYMENT",
      entityId: employmentId,
    });
    return { reprovisioned: bindings.length, cpSaved };
  }

  /**
   * Org disconnected a satellite: revoke every active binding for that key
   * and emit STAFF_DEACTIVATED while the endpoint can still be reached.
   */
  async revokeAllForSatellite(
    organizationId: string,
    satelliteKey: string,
    actorUserId: string,
  ): Promise<{ revoked: number }> {
    const key = satelliteKey.trim();
    if (
      !(WORKFORCE_OPERATIONAL_SATELLITE_KEYS as readonly string[]).includes(key)
    ) {
      return { revoked: 0 };
    }
    const bindings = await this.prisma.workforceRoleBinding.findMany({
      where: {
        satelliteKey: key,
        status: RoleBindingStatus.ACTIVE,
        employment: { organizationId },
      },
      include: {
        employment: {
          select: {
            id: true,
            globalPersonId: true,
            financeEmployeeId: true,
          },
        },
      },
    });
    if (bindings.length === 0) return { revoked: 0 };

    let anchorOrganizationId = organizationId;
    try {
      const link = await this.scope.resolveScopeForCommercialOrg(organizationId);
      anchorOrganizationId = link.workforceScope.anchorOrganizationId;
    } catch (err) {
      this.logger.warn(
        `revokeAllForSatellite: workforce scope unresolved for org=${organizationId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
    for (const binding of bindings) {
      await this.revokeBindingAndLinkedGrant(binding);
      await this.emitDeactivated({
        organizationId: anchorOrganizationId,
        globalPersonId: binding.employment.globalPersonId,
        employmentId: binding.employment.id,
        financeEmployeeId: binding.employment.financeEmployeeId,
        binding,
      });
    }
    await this.prisma.workforceManualGrant.updateMany({
      where: {
        satelliteKey: key,
        revokedAt: null,
        employment: { organizationId },
      },
      data: { revokedAt: new Date() },
    });
    await this.audit.log({
      organizationId,
      actorUserId,
      action: "SATELLITE_ACCESS_REVOKED",
      entityType: "SATELLITE",
      entityId: key,
      payload: { revoked: bindings.length },
    });
    return { revoked: bindings.length };
  }

  private async syncSatelliteAccess(
    organizationId: string,
    _actorUserId: string,
    employment: {
      id: string;
      globalPersonId: string;
      financeEmployeeId: string | null;
      positionId: string;
      workforceScopeId: string;
      satelliteStaffLogin: string | null;
      satelliteStaffPin: string | null;
      satelliteStaffPinHash?: string | null;
      orgUnit: { name: string };
      position: { name: string };
    },
    requestedKeys: string[],
  ): Promise<void> {
    const desired = await this.resolveEntitledSatellites(
      organizationId,
      requestedKeys,
    );
    const desiredSet = new Set(desired);
    const active = await this.prisma.workforceRoleBinding.findMany({
      where: {
        employmentId: employment.id,
        status: RoleBindingStatus.ACTIVE,
      },
    });
    const bySatellite = new Map<string, typeof active>();
    for (const row of active) {
      const list = bySatellite.get(row.satelliteKey) ?? [];
      list.push(row);
      bySatellite.set(row.satelliteKey, list);
    }

    const link = await this.scope.resolveScopeForCommercialOrg(organizationId);
    const profile = await this.mdm.getPersonOpsProfile(
      employment.globalPersonId,
      organizationId,
    );
    const fullName = provisionDisplayName(profile, employment.globalPersonId);

    for (const [satelliteKey, rows] of bySatellite) {
      if (desiredSet.has(satelliteKey)) continue;
      for (const binding of rows) {
        await this.revokeBindingAndLinkedGrant(binding);
      }
      // Orphan grants (Active list, REVOKED/missing binding) have no manualGrantId
      // on the hire-default row — clear them by satellite too.
      await this.prisma.workforceManualGrant.updateMany({
        where: {
          employmentId: employment.id,
          satelliteKey,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      const primary = rows[0];
      if (primary) {
        await this.emitDeactivated({
          organizationId: link.workforceScope.anchorOrganizationId,
          globalPersonId: employment.globalPersonId,
          employmentId: employment.id,
          financeEmployeeId: employment.financeEmployeeId,
          binding: primary,
        });
      }
    }

    for (const satelliteKey of desired) {
      if (bySatellite.has(satelliteKey)) continue;
      const satelliteRole = await this.templates.resolveRole(
        employment.positionId,
        satelliteKey,
        organizationId,
      );
      const binding = await this.prisma.workforceRoleBinding.upsert({
        where: {
          employmentId_satelliteKey_satelliteRole: {
            employmentId: employment.id,
            satelliteKey,
            satelliteRole,
          },
        },
        create: {
          employmentId: employment.id,
          satelliteKey,
          satelliteRole,
          source: RoleBindingSource.HIRE_DEFAULT,
          status: RoleBindingStatus.ACTIVE,
        },
        update: {
          status: RoleBindingStatus.ACTIVE,
          source: RoleBindingSource.HIRE_DEFAULT,
          lastProvisionError: null,
        },
      });
      await this.emitProvisioned({
        organizationId: link.workforceScope.anchorOrganizationId,
        globalPersonId: employment.globalPersonId,
        employment,
        binding,
        fullName,
        position: employment.position,
      });
    }

    const remainingHere = await this.prisma.workforceRoleBinding.count({
      where: {
        employmentId: employment.id,
        status: RoleBindingStatus.ACTIVE,
      },
    });
    if (remainingHere === 0) {
      const remainingPerson = await this.prisma.workforceRoleBinding.count({
        where: {
          status: RoleBindingStatus.ACTIVE,
          employment: {
            globalPersonId: employment.globalPersonId,
            workforceScopeId: employment.workforceScopeId,
          },
        },
      });
      if (remainingPerson === 0) {
        await this.prisma.workforceSeatAllocation.updateMany({
          where: {
            workforceScopeId: employment.workforceScopeId,
            globalPersonId: employment.globalPersonId,
            status: RoleBindingStatus.ACTIVE,
          },
          data: { status: RoleBindingStatus.REVOKED },
        });
      }
    } else {
      const existingSeat = await this.prisma.workforceSeatAllocation.findFirst({
        where: {
          workforceScopeId: employment.workforceScopeId,
          globalPersonId: employment.globalPersonId,
          status: RoleBindingStatus.ACTIVE,
        },
      });
      if (shouldAllocateNewSeat(desired, Boolean(existingSeat))) {
        await this.seats.assertSeatAvailable(
          employment.workforceScopeId,
          employment.globalPersonId,
          organizationId,
        );
        await this.seats.allocateSeat(
          employment.workforceScopeId,
          employment.globalPersonId,
          employment.id,
        );
      }
    }
  }

  /**
   * Unchecking a satellite or disconnecting it must not leave a Manual Grants
   * row with revokedAt null while its binding is REVOKED — the Active list
   * would still show the grant and clinic would keep the hire-default role.
   */
  private async revokeBindingAndLinkedGrant(binding: {
    id: string;
    manualGrantId?: string | null;
  }): Promise<void> {
    const existing = this.prisma.workforceRoleBinding.findUnique
      ? await this.prisma.workforceRoleBinding.findUnique({
          where: { id: binding.id },
          include: {
            employment: {
              select: { organizationId: true, platformUserId: true },
            },
          },
        })
      : null;
    await this.prisma.workforceRoleBinding.update({
      where: { id: binding.id },
      data: { status: RoleBindingStatus.REVOKED },
    });
    if (existing) {
      await this.noteRoleBinding({
        organizationId: existing.employment.organizationId,
        employmentId: existing.employmentId,
        platformUserId: existing.employment.platformUserId,
        eventType: OrganizationMembershipEventType.ROLE_BINDING_REVOKED,
        satelliteKey: existing.satelliteKey,
        satelliteRole: existing.satelliteRole,
        roleBindingId: existing.id,
      });
    }
    if (!binding.manualGrantId) return;
    await this.prisma.workforceManualGrant.updateMany({
      where: { id: binding.manualGrantId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Active grant (revokedAt null) with a REVOKED binding: put the binding back
   * so the next fan-out matches what Security Admin shows.
   */
  private async healOrphanManualGrantBindings(employmentId: string): Promise<void> {
    const grants = await this.prisma.workforceManualGrant.findMany({
      where: { employmentId, revokedAt: null },
    });
    for (const grant of grants) {
      await this.prisma.workforceRoleBinding.upsert({
        where: {
          employmentId_satelliteKey_satelliteRole: {
            employmentId,
            satelliteKey: grant.satelliteKey,
            satelliteRole: grant.satelliteRole,
          },
        },
        create: {
          employmentId,
          satelliteKey: grant.satelliteKey,
          satelliteRole: grant.satelliteRole,
          source: RoleBindingSource.MANUAL_GRANT,
          manualGrantId: grant.id,
          status: RoleBindingStatus.ACTIVE,
        },
        update: {
          status: RoleBindingStatus.ACTIVE,
          source: RoleBindingSource.MANUAL_GRANT,
          manualGrantId: grant.id,
          lastProvisionError: null,
        },
      });
    }
  }

  private async emitDeactivated(args: {
    organizationId: string;
    globalPersonId: string;
    employmentId: string;
    financeEmployeeId: string | null;
    binding: {
      id: string;
      satelliteKey: string;
      satelliteUserId?: string | null;
    };
  }): Promise<void> {
    const staffCode = staffCodeFromEmployment(args.employmentId);
    if (!args.binding.satelliteUserId) {
      await this.prisma.workforceRoleBinding.update({
        where: { id: args.binding.id },
        data: {
          provisionState: "FAILED",
          lastProvisionError: "MISSING_SATELLITE_USER_ID",
          lastProvisionAt: new Date(),
        },
      });
    }
    await this.satelliteEvents.enqueue({
      type: SATELLITE_STAFF_DEACTIVATED,
      organizationId: args.organizationId,
      correlationId: randomUUID(),
      occurredAt: new Date().toISOString(),
      globalPersonId: args.globalPersonId,
      payload: {
        cpEmploymentId: args.employmentId,
        ...(args.financeEmployeeId
          ? { financeEmployeeId: args.financeEmployeeId }
          : {}),
        satelliteKey: args.binding.satelliteKey,
        staffCode,
        roleBindingId: args.binding.id,
        ...(args.binding.satelliteUserId
          ? { satelliteUserId: args.binding.satelliteUserId }
          : {}),
      },
    });
  }

  private async emitProvisioned(args: {
    organizationId: string;
    globalPersonId: string;
    employment: {
      id: string;
      financeEmployeeId: string | null;
      orgUnit: { name: string };
      satelliteStaffLogin?: string | null;
      satelliteStaffPin?: string | null;
      satelliteStaffPinHash?: string | null;
      platformUserId?: string | null;
    };
    binding: { id: string; satelliteKey: string; satelliteRole: string };
    fullName: string;
    pin?: string;
    login?: string;
    position: { name: string };
  }) {
    const staffCode = staffCodeFromEmployment(args.employment.id);
    const login = resolveSatelliteStaffLogin(
      args.employment.id,
      args.employment.satelliteStaffLogin,
      args.login,
    );
    await assertPlatformStaffReadyForSatelliteRole(
      { prisma: this.prisma, authService: this.authService },
      {
        organizationId: args.organizationId,
        platformUserId: args.employment.platformUserId,
        satelliteRole: args.binding.satelliteRole,
        login,
        pinOverride: args.pin,
      },
    );
    const pinHash = await requireSatelliteStaffPinHash({
      pinOverride: args.pin,
      satelliteStaffPinHash: args.employment.satelliteStaffPinHash,
      satelliteStaffPin: args.employment.satelliteStaffPin,
    });
    await this.prisma.workforceRoleBinding.update({
      where: { id: args.binding.id },
      data: {
        provisionState: "PENDING",
        lastProvisionError: null,
        lastProvisionAt: new Date(),
      },
    });
    await this.satelliteEvents.enqueue({
      type: SATELLITE_STAFF_PROVISIONED,
      organizationId: args.organizationId,
      correlationId: randomUUID(),
      occurredAt: new Date().toISOString(),
      globalPersonId: args.globalPersonId,
      payload: {
        cpEmploymentId: args.employment.id,
        ...(args.employment.financeEmployeeId
          ? { financeEmployeeId: args.employment.financeEmployeeId }
          : {}),
        satelliteKey: args.binding.satelliteKey,
        satelliteRole: args.binding.satelliteRole,
        staffCode,
        fullName: args.fullName,
        pinHash,
        login,
        ...(args.employment.platformUserId
          ? { platformUserId: args.employment.platformUserId }
          : {}),
        positionTitle: args.position.name,
        orgUnitName: args.employment.orgUnit.name,
        roleBindingId: args.binding.id,
      },
    });
  }

  private async resolveEntitledSatellites(
    organizationId: string,
    requested?: string[],
  ): Promise<string[]> {
    const industryKeys = [...WORKFORCE_OPERATIONAL_SATELLITE_KEYS];
    const entitled: string[] = [];
    for (const key of industryKeys) {
      if (await this.subscriptionAccess.hasModule(organizationId, key)) {
        entitled.push(key);
      }
    }
    return filterEntitledSatellites(entitled, requested);
  }
}

function toPersonnelOrderRef(
  row:
    | {
        id: string;
        type: string;
        status: string;
        orderNumber: string;
        employmentId?: string | null;
      }
    | null
    | undefined,
) {
  if (!row) return null;
  return {
    id: row.id,
    type: row.type,
    status: row.status,
    orderNumber: row.orderNumber,
    employmentId: row.employmentId ?? null,
  };
}
