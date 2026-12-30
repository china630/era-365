import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { ModuleRef } from "@nestjs/core";
import { CommercialOutletStatus, OrgOperatingMode } from "@era365/database";
import { AccessControlService } from "../access/access-control.service";
import { SatelliteChannelsService } from "../channels/satellite-channels.service";
import { PrismaService } from "../prisma/prisma.service";
import { OrgDepartmentsService } from "../admin/org-departments.service";
import type { CreateDepartmentOrgDto } from "../admin/dto/create-department-org.dto";
import type { CreateCommercialOutletDto } from "./dto/structure-outlet.dto";
import type { UpdateCommercialOutletDto } from "./dto/structure-outlet.dto";
import { SATELLITE_KEY_FNB } from "../satellite-events/satellite-endpoint-registry.service";
import { FnbOutletMaterializeService } from "./fnb-outlet-materialize.service";

@Injectable()
export class StructureService {
  private readonly log = new Logger(StructureService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessControlService,
    private readonly moduleRef: ModuleRef,
    private readonly fnbOutletMaterialize: FnbOutletMaterializeService,
  ) {}

  async assertMember(userId: string, organizationId: string): Promise<void> {
    const m = await this.prisma.organizationMembership.findUnique({
      where: {
        userId_organizationId: { userId, organizationId },
      },
    });
    if (!m || m.deletedAt) {
      throw new ForbiddenException("Organization access denied");
    }
  }

  async assertOwner(userId: string, organizationId: string): Promise<void> {
    await this.access.assertOwnerForBilling(userId, organizationId);
  }

  private resolveTreeRootOrgId(org: {
    id: string;
    operatingMode: OrgOperatingMode;
    parentOrgId: string | null;
  }): string {
    if (org.operatingMode === OrgOperatingMode.DEPARTMENT && org.parentOrgId) {
      return org.parentOrgId;
    }
    return org.id;
  }

  async getTreeForOrganization(organizationId: string) {
    const rootOrg = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        name: true,
        operatingMode: true,
        parentOrgId: true,
        subscription: { select: { isBlocked: true } },
      },
    });
    if (!rootOrg) throw new NotFoundException("Organization not found");

    const rootId = this.resolveTreeRootOrgId(rootOrg);
    const [root, departments] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: rootId },
        select: {
          id: true,
          name: true,
          operatingMode: true,
          parentOrgId: true,
          subscription: { select: { isBlocked: true } },
        },
      }),
      this.prisma.organization.findMany({
        where: { parentOrgId: rootId },
        select: {
          id: true,
          name: true,
          operatingMode: true,
          parentOrgId: true,
          subscription: { select: { isBlocked: true } },
        },
        orderBy: { name: "asc" },
      }),
    ]);

    if (!root) throw new NotFoundException("Root organization not found");

    const orgIds = [root.id, ...departments.map((d) => d.id)];
    const [entitlements, outlets] = await Promise.all([
      this.prisma.organizationSatelliteEntitlement.findMany({
        where: { organizationId: { in: orgIds } },
        include: { satellite: { select: { key: true, name: true } } },
      }),
      this.prisma.commercialOutlet.findMany({
        where: { organizationId: { in: orgIds } },
        orderBy: [{ satelliteKey: "asc" }, { code: "asc" }],
      }),
    ]);

    const blockedByOrg = new Map<string, boolean>();
    for (const id of orgIds) {
      const o =
        id === root.id
          ? root
          : departments.find((d) => d.id === id);
      blockedByOrg.set(id, o?.subscription?.isBlocked ?? false);
    }

    const mapOrgNode = (o: {
      id: string;
      name: string;
      operatingMode: OrgOperatingMode;
      parentOrgId: string | null;
      subscription: { isBlocked: boolean } | null;
    }) => {
      const orgBlocked = o.subscription?.isBlocked ?? false;
      const parentBlocked =
        o.parentOrgId != null
          ? (blockedByOrg.get(o.parentOrgId) ?? false)
          : false;
      const sats = entitlements
        .filter((e) => e.organizationId === o.id)
        .map((e) => {
          const satOutlets = outlets.filter(
            (out) =>
              out.organizationId === o.id &&
              out.satelliteKey === e.satelliteKey,
          );
          const satSuspended = e.suspendedAt != null;
          const inheritedOff = orgBlocked || parentBlocked;
          return {
            satelliteKey: e.satelliteKey,
            name: e.satellite.name,
            suspendedAt: e.suspendedAt,
            suspended: satSuspended,
            effectiveSuspended: inheritedOff || satSuspended,
            inheritedOffReason: inheritedOff ? "organization_blocked" : null,
            outlets: satOutlets.map((out) => ({
              id: out.id,
              code: out.code,
              name: out.name,
              status: out.status,
              effectiveSuspended:
                inheritedOff ||
                satSuspended ||
                out.status === CommercialOutletStatus.SUSPENDED,
            })),
          };
        });
      return {
        organizationId: o.id,
        name: o.name,
        operatingMode: o.operatingMode,
        parentOrgId: o.parentOrgId,
        isBlocked: orgBlocked,
        effectiveBlocked: orgBlocked || parentBlocked,
        inheritedOffReason: parentBlocked ? "parent_blocked" : null,
        satellites: sats,
      };
    };

    return {
      rootOrganizationId: root.id,
      activeOrganizationId: organizationId,
      organization: mapOrgNode(root),
      departments: departments.map(mapOrgNode),
    };
  }

  async setSatelliteSuspended(
    userId: string,
    organizationId: string,
    satelliteKey: string,
    suspend: boolean,
  ) {
    await this.assertOwner(userId, organizationId);
    const ent = await this.prisma.organizationSatelliteEntitlement.findUnique({
      where: {
        organizationId_satelliteKey: { organizationId, satelliteKey },
      },
    });
    if (!ent) {
      throw new NotFoundException("Satellite entitlement not found for org");
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.organizationSatelliteEntitlement.update({
        where: {
          organizationId_satelliteKey: { organizationId, satelliteKey },
        },
        data: { suspendedAt: suspend ? now : null },
      });
      await tx.satelliteEndpoint.updateMany({
        where: { organizationId, satelliteKey },
        data: { enabled: !suspend },
      });
    });
    try {
      const channels = this.moduleRef.get(SatelliteChannelsService, {
        strict: false,
      });
      if (channels) await channels.syncPlatformChannels(organizationId);
    } catch (err) {
      this.log.warn(
        `Channel sync after suspend failed for ${organizationId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    return {
      organizationId,
      satelliteKey,
      suspended: suspend,
      suspendedAt: suspend ? now.toISOString() : null,
    };
  }

  async listOutlets(organizationId: string, satelliteKey?: string) {
    return this.prisma.commercialOutlet.findMany({
      where: {
        organizationId,
        ...(satelliteKey ? { satelliteKey } : {}),
      },
      orderBy: [{ satelliteKey: "asc" }, { code: "asc" }],
    });
  }

  /**
   * Owner creates a DEPARTMENT under the active STANDALONE org.
   * Forbidden when the session org is already a department.
   */
  async createDepartment(
    userId: string,
    organizationId: string,
    dto: CreateDepartmentOrgDto,
  ) {
    await this.assertOwner(userId, organizationId);
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, operatingMode: true },
    });
    if (!org) throw new NotFoundException("Organization not found");
    if (org.operatingMode === OrgOperatingMode.DEPARTMENT) {
      throw new BadRequestException(
        "Switch to the parent company before adding a department",
      );
    }

    let departments: OrgDepartmentsService | undefined;
    try {
      departments = this.moduleRef.get(OrgDepartmentsService, { strict: false });
    } catch {
      departments = undefined;
    }
    if (!departments) {
      throw new BadRequestException("Department provision is unavailable");
    }
    return departments.createUnderParent(organizationId, dto, {
      actorUserId: userId,
    });
  }

  async createOutlet(
    userId: string,
    organizationId: string,
    dto: CreateCommercialOutletDto,
  ) {
    await this.assertOwner(userId, organizationId);
    const ent = await this.prisma.organizationSatelliteEntitlement.findUnique({
      where: {
        organizationId_satelliteKey: {
          organizationId,
          satelliteKey: dto.satelliteKey,
        },
      },
    });
    if (!ent) {
      throw new BadRequestException(
        "Connect the satellite before registering outlets",
      );
    }
    if (ent.suspendedAt != null) {
      throw new BadRequestException({
        code: "SATELLITE_SUSPENDED",
        message: "Resume the satellite before registering outlets",
      });
    }
    const row = await this.prisma.commercialOutlet.create({
      data: {
        organizationId,
        satelliteKey: dto.satelliteKey,
        code: dto.code.trim().toUpperCase(),
        name: dto.name.trim(),
      },
    });
    if (row.satelliteKey === SATELLITE_KEY_FNB) {
      this.fnbOutletMaterialize.fireAndForget(row);
    }
    return row;
  }

  /** Service-token upsert from satellite ops create (idempotent on org+sat+code). */
  async upsertOutletFromSatellite(input: {
    organizationId: string;
    satelliteKey: string;
    code: string;
    name: string;
  }) {
    const code = input.code.trim().toUpperCase();
    if (!code || !input.organizationId || !input.satelliteKey) {
      throw new BadRequestException("organizationId, satelliteKey, and code required");
    }
    const incomingName = input.name.trim();
    const aliasCodes =
      input.satelliteKey === SATELLITE_KEY_FNB
        ? (() => {
            const base = code.startsWith("FNB-") ? code.slice(4) : code;
            const prefixed = `FNB-${base}`;
            return base === code ? [code, prefixed] : [code, base];
          })()
        : [code];

    const existing = await this.prisma.commercialOutlet.findFirst({
      where: {
        organizationId: input.organizationId,
        satelliteKey: input.satelliteKey,
        code: { in: aliasCodes },
      },
    });

    if (existing) {
      const placeholderName =
        !incomingName ||
        incomingName === code ||
        incomingName === existing.code ||
        (code.startsWith("FNB-") && incomingName === code.slice(4));
      const name = placeholderName ? existing.name : incomingName || existing.name;
      return this.prisma.commercialOutlet.update({
        where: { id: existing.id },
        data: {
          ...(placeholderName ? {} : { name }),
        },
      });
    }

    const createName = incomingName || code;
    return this.prisma.commercialOutlet.create({
      data: {
        organizationId: input.organizationId,
        satelliteKey: input.satelliteKey,
        code,
        name: createName,
        status: CommercialOutletStatus.ACTIVE,
      },
    });
  }

  async updateOutlet(
    userId: string,
    organizationId: string,
    outletId: string,
    dto: UpdateCommercialOutletDto,
  ) {
    await this.assertOwner(userId, organizationId);
    const row = await this.prisma.commercialOutlet.findFirst({
      where: { id: outletId, organizationId },
    });
    if (!row) throw new NotFoundException("Outlet not found");
    const updated = await this.prisma.commercialOutlet.update({
      where: { id: outletId },
      data: {
        ...(dto.name != null ? { name: dto.name.trim() } : {}),
        ...(dto.status != null ? { status: dto.status } : {}),
      },
    });
    if (updated.satelliteKey === SATELLITE_KEY_FNB) {
      this.fnbOutletMaterialize.fireAndForget(updated);
    }
    return updated;
  }

  /** Service-token backfill: CP commercial F&B outlets → satellite ops rows. */
  async backfillFnbCommercialOutlets(organizationId: string) {
    const rows = await this.prisma.commercialOutlet.findMany({
      where: { organizationId, satelliteKey: SATELLITE_KEY_FNB },
      orderBy: { code: "asc" },
    });
    return this.fnbOutletMaterialize.materializeOutlets(rows);
  }

  async deleteOutlet(
    userId: string,
    organizationId: string,
    outletId: string,
  ) {
    await this.assertOwner(userId, organizationId);
    const row = await this.prisma.commercialOutlet.findFirst({
      where: { id: outletId, organizationId },
    });
    if (!row) throw new NotFoundException("Outlet not found");
    if (row.satelliteKey === SATELLITE_KEY_FNB) {
      this.fnbOutletMaterialize.fireAndForget({
        ...row,
        status: CommercialOutletStatus.SUSPENDED,
      });
    }
    await this.prisma.commercialOutlet.delete({ where: { id: outletId } });
    return { deleted: true, id: outletId };
  }
}
