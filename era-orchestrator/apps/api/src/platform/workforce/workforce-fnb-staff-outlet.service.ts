import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { CommercialOutletStatus } from "@era365/database";
import { PrismaService } from "../../prisma/prisma.service";
import { FnbStaffOutletSyncService } from "../../structure/fnb-staff-outlet-sync.service";
import { SATELLITE_KEY_FNB } from "../../satellite-events/satellite-endpoint-registry.service";

export type FnbOutletAssignmentInput = {
  outletCodes: string[];
  primaryOutletCode?: string | null;
};

export type FnbReplaceActor = {
  actorUserId?: string | null;
  actorEmploymentId?: string | null;
  /** Service-token replace authorized without manager actor (org admin path). */
  elevated?: boolean;
};

@Injectable()
export class WorkforceFnbStaffOutletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sync: FnbStaffOutletSyncService,
  ) {}

  normalizeCode(raw: string): string {
    const trimmed = raw.trim().toUpperCase();
    return trimmed.startsWith("FNB-") ? trimmed.slice(4) : trimmed;
  }

  private async listCommercialByOpsCodes(organizationId: string, codes: string[]) {
    const normalized = [...new Set(codes.map((c) => this.normalizeCode(c)))];
    const commercial = await this.prisma.commercialOutlet.findMany({
      where: {
        organizationId,
        satelliteKey: SATELLITE_KEY_FNB,
        OR: normalized.flatMap((code) => [{ code }, { code: `FNB-${code}` }]),
      },
    });
    const byOps = new Map<string, (typeof commercial)[number]>();
    for (const row of commercial) {
      byOps.set(this.normalizeCode(row.code), row);
    }
    return { normalized, byOps, all: commercial };
  }

  async listForEmployment(organizationId: string, employmentId: string) {
    const rows = await this.prisma.workforceFnbStaffOutletAccess.findMany({
      where: { organizationId, employmentId },
      include: { commercialOutlet: true },
      orderBy: [{ isPrimary: "desc" }, { commercialOutlet: { code: "asc" } }],
    });
    return rows.map((r) => ({
      commercialOutletId: r.commercialOutletId,
      code: this.normalizeCode(r.commercialOutlet.code),
      commercialCode: r.commercialOutlet.code,
      name: r.commercialOutlet.name,
      status: r.commercialOutlet.status,
      isPrimary: r.isPrimary,
    }));
  }

  async listRegistryOpsCodes(organizationId: string): Promise<string[]> {
    const outlets = await this.prisma.commercialOutlet.findMany({
      where: {
        organizationId,
        satelliteKey: SATELLITE_KEY_FNB,
        status: CommercialOutletStatus.ACTIVE,
      },
      select: { code: true },
    });
    return [...new Set(outlets.map((o) => this.normalizeCode(o.code)))];
  }

  private async employmentHasOutletsManage(
    organizationId: string,
    employmentId: string,
  ): Promise<boolean> {
    const employment = await this.prisma.workforceEmployment.findFirst({
      where: { id: employmentId, organizationId },
      select: { platformUserId: true },
    });
    if (!employment?.platformUserId) return false;
    const membership = await this.prisma.organizationMembership.findFirst({
      where: {
        organizationId,
        userId: employment.platformUserId,
        deletedAt: null,
      },
      include: { organizationRole: true },
    });
    if (!membership) return false;
    if (membership.role === "OWNER") return true;
    const raw = membership.organizationRole?.permissionsJson ?? "[]";
    try {
      const perms = JSON.parse(raw) as string[];
      return perms.includes("api:outlets.manage");
    } catch {
      return false;
    }
  }

  async listEditorForEmployment(organizationId: string, employmentId: string) {
    const outlets = await this.prisma.commercialOutlet.findMany({
      where: {
        organizationId,
        satelliteKey: SATELLITE_KEY_FNB,
      },
      orderBy: { code: "asc" },
    });
    const assigned = await this.listForEmployment(organizationId, employmentId);
    const byCode = new Map(assigned.map((a) => [a.code, a]));
    return outlets.map((o) => {
      const code = this.normalizeCode(o.code);
      const hit = byCode.get(code);
      return {
        commercialOutletId: o.id,
        code,
        commercialCode: o.code,
        name: o.name,
        status: o.status,
        assigned: Boolean(hit),
        isPrimary: hit?.isPrimary ?? false,
      };
    });
  }

  private async managedOutletCodesForActor(
    organizationId: string,
    actor: FnbReplaceActor | null,
  ): Promise<string[] | null> {
    if (!actor?.actorEmploymentId && !actor?.actorUserId) return null;
    if (actor.actorEmploymentId) {
      const rows = await this.prisma.workforceFnbStaffOutletAccess.findMany({
        where: { organizationId, employmentId: actor.actorEmploymentId },
        include: { commercialOutlet: true },
      });
      return rows
        .filter((r) => r.commercialOutlet.status === CommercialOutletStatus.ACTIVE)
        .map((r) => this.normalizeCode(r.commercialOutlet.code));
    }
    return null;
  }

  private async assertActorMayEditTarget(
    organizationId: string,
    employmentId: string,
    actor: FnbReplaceActor | null,
  ): Promise<string[] | null> {
    const managed = await this.managedOutletCodesForActor(organizationId, actor);
    if (actor?.actorEmploymentId && actor.actorEmploymentId === employmentId) {
      throw new ForbiddenException("Cannot change your own outlet assignments");
    }
    const employment = await this.prisma.workforceEmployment.findFirst({
      where: { id: employmentId, organizationId },
    });
    if (!employment) throw new NotFoundException("Employment not found");
    if (managed && (await this.employmentHasOutletsManage(organizationId, employmentId))) {
      throw new ForbiddenException("Cannot change outlet assignments for an organization admin");
    }
    return managed;
  }

  async replaceForEmployment(
    organizationId: string,
    employmentId: string,
    input: FnbOutletAssignmentInput,
    actor: FnbReplaceActor | null,
    clientFnbRevision?: number,
  ) {
    if (!actor?.elevated && !actor?.actorUserId && !actor?.actorEmploymentId) {
      throw new ForbiddenException("Actor context required for staff-outlet replace");
    }

    if (clientFnbRevision != null && Number.isFinite(clientFnbRevision)) {
      const orchMaxRow = await this.prisma.workforceFnbStaffOutletAccess.aggregate({
        where: { organizationId, employmentId },
        _max: { revision: true },
      });
      const orchMax = orchMaxRow._max.revision ?? 0;
      if (orchMax > clientFnbRevision) {
        throw new ConflictException("ORCH_REVISION_NEWER");
      }
    }

    const managedOutletCodes = await this.assertActorMayEditTarget(
      organizationId,
      employmentId,
      actor,
    );

    const employment = await this.prisma.workforceEmployment.findFirst({
      where: { id: employmentId, organizationId },
    });
    if (!employment) throw new NotFoundException("Employment not found");

    const submitted = [...new Set(input.outletCodes.map((c) => this.normalizeCode(c)).filter(Boolean))];
    if (submitted.length === 0) {
      throw new BadRequestException("At least one outlet required");
    }

    const existing = await this.listForEmployment(organizationId, employmentId);
    if (existing.length === 0 && actor?.actorUserId) {
      throw new BadRequestException(
        "Staff outlet assignments must be imported from F&B before editing in control plane",
      );
    }
    const existingCodes = existing.map((e) => e.code);

    let codes = submitted;
    if (managedOutletCodes) {
      const allowed = new Set(managedOutletCodes);
      for (const code of submitted) {
        if (!allowed.has(code)) {
          throw new ForbiddenException(`Outlet ${code} is outside your management scope`);
        }
      }
      const outside = existingCodes.filter((c) => !allowed.has(c));
      codes = [...new Set([...outside, ...submitted])];
    }

    const primary =
      input.primaryOutletCode != null && input.primaryOutletCode !== ""
        ? this.normalizeCode(input.primaryOutletCode)
        : codes[0]!;
    if (!codes.includes(primary)) {
      throw new BadRequestException("Primary outlet must be among assigned outlets");
    }

    const { byOps } = await this.listCommercialByOpsCodes(organizationId, codes);
    const missing = codes.filter((c) => !byOps.has(c));
    if (missing.length > 0) {
      throw new BadRequestException(`Unknown F&B outlets: ${missing.join(", ")}`);
    }

    const revisionRow = await this.prisma.workforceFnbStaffOutletAccess.aggregate({
      where: { organizationId, employmentId },
      _max: { revision: true },
    });
    const revision = (revisionRow._max.revision ?? 0) + 1;

    await this.prisma.$transaction(async (tx) => {
      await tx.workforceFnbStaffOutletAccess.deleteMany({
        where: { organizationId, employmentId },
      });
      for (const code of codes) {
        const outlet = byOps.get(code)!;
        await tx.workforceFnbStaffOutletAccess.create({
          data: {
            organizationId,
            employmentId,
            commercialOutletId: outlet.id,
            isPrimary: code === primary,
            revision,
            createdByUserId: actor?.actorUserId ?? null,
          },
        });
      }
    });

    const assignments = codes.map((code) => {
      const outlet = byOps.get(code)!;
      return {
        cpEmploymentId: employmentId,
        outletCode: outlet.code,
        isPrimary: code === primary,
      };
    });

    const registryOpsCodes = await this.listRegistryOpsCodes(organizationId);
    await this.sync.pushAssignments({
      organizationId,
      revision,
      assignments,
      registryOpsCodes,
    });

    return this.listForEmployment(organizationId, employmentId);
  }

  async backfillFromFnbExport(
    organizationId: string,
    rows: Array<{
      cpEmploymentId: string;
      outletCode: string;
      isPrimary: boolean;
      cpRevision?: number;
    }>,
  ) {
    let upserted = 0;
    const applied: Array<{
      cpEmploymentId: string;
      outletCode: string;
      revision: number;
    }> = [];
    const skipped: Array<{
      cpEmploymentId: string;
      outletCode: string;
      reason: string;
      orchRevision?: number;
    }> = [];
    for (const batch of this.batchByEmployment(rows)) {
      const { cpEmploymentId, items } = batch;
      const employment = await this.prisma.workforceEmployment.findFirst({
        where: { id: cpEmploymentId, organizationId },
      });
      if (!employment) {
        for (const item of items) {
          skipped.push({
            cpEmploymentId,
            outletCode: item.outletCode,
            reason: "EMPLOYMENT_NOT_FOUND",
          });
        }
        continue;
      }

      const codes = items.map((i) => this.normalizeCode(i.outletCode));
      const { byOps, all } = await this.listCommercialByOpsCodes(organizationId, codes);
      await this.prisma.$transaction(async (tx) => {
        for (const item of items) {
          const code = this.normalizeCode(item.outletCode);
          const outlet = byOps.get(code);
          if (!outlet) {
            const candidates = all.map((c) => this.normalizeCode(c.code)).join(", ");
            skipped.push({
              cpEmploymentId,
              outletCode: item.outletCode,
              reason: [
                "F&B_OPS_ONLY",
                `F&B ops outlet ${code} has no matching CommercialOutlet in orchestrator`,
                `(CP registry codes: ${candidates || "none"}; never alias to another outlet)`,
                "Register via Workspace Structure → new F&B POS commercial outlet",
                "(StructureService → FnbOutletMaterializeService materialize)",
              ].join(" "),
            });
            continue;
          }
          const fnbRev = item.cpRevision ?? 0;
          const existingRow = await tx.workforceFnbStaffOutletAccess.findUnique({
            where: {
              organizationId_employmentId_commercialOutletId: {
                organizationId,
                employmentId: employment.id,
                commercialOutletId: outlet.id,
              },
            },
          });
          if (existingRow && existingRow.revision > fnbRev) {
            skipped.push({
              cpEmploymentId,
              outletCode: item.outletCode,
              reason: "ORCH_REVISION_NEWER",
              orchRevision: existingRow.revision,
            });
            continue;
          }
          const nextRevision = existingRow
            ? Math.max(existingRow.revision, fnbRev) + 1
            : Math.max(fnbRev, 0) + 1;
          await tx.workforceFnbStaffOutletAccess.upsert({
            where: {
              organizationId_employmentId_commercialOutletId: {
                organizationId,
                employmentId: employment.id,
                commercialOutletId: outlet.id,
              },
            },
            create: {
              organizationId,
              employmentId: employment.id,
              commercialOutletId: outlet.id,
              isPrimary: item.isPrimary,
              revision: nextRevision,
            },
            update: {
              isPrimary: item.isPrimary,
              revision: nextRevision,
            },
          });
          upserted += 1;
          applied.push({
            cpEmploymentId,
            outletCode: item.outletCode,
            revision: nextRevision,
          });
        }
      });
    }
    return { upserted, skipped, applied };
  }

  private *batchByEmployment(
    rows: Array<{
      cpEmploymentId: string;
      outletCode: string;
      isPrimary: boolean;
      cpRevision?: number;
    }>,
  ) {
    const map = new Map<string, typeof rows>();
    for (const row of rows) {
      const list = map.get(row.cpEmploymentId) ?? [];
      list.push(row);
      map.set(row.cpEmploymentId, list);
    }
    for (const [cpEmploymentId, items] of map) {
      yield { cpEmploymentId, items };
    }
  }
}