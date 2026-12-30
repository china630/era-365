import {
  BadRequestException,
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

@Injectable()
export class WorkforceFnbStaffOutletService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sync: FnbStaffOutletSyncService,
  ) {}

  private normalizeCode(raw: string): string {
    const trimmed = raw.trim().toUpperCase();
    return trimmed.startsWith("FNB-") ? trimmed.slice(4) : trimmed;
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

  async listEditorForEmployment(organizationId: string, employmentId: string) {
    const outlets = await this.prisma.commercialOutlet.findMany({
      where: {
        organizationId,
        satelliteKey: SATELLITE_KEY_FNB,
        status: CommercialOutletStatus.ACTIVE,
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

  async replaceForEmployment(
    organizationId: string,
    employmentId: string,
    input: FnbOutletAssignmentInput,
    actorUserId?: string | null,
    managedOutletCodes?: string[] | null,
  ) {
    const employment = await this.prisma.workforceEmployment.findFirst({
      where: { id: employmentId, organizationId },
    });
    if (!employment) throw new NotFoundException("Employment not found");

    const codes = [...new Set(input.outletCodes.map((c) => this.normalizeCode(c)).filter(Boolean))];
    if (codes.length === 0) {
      throw new BadRequestException("At least one outlet required");
    }

    if (managedOutletCodes) {
      const allowed = new Set(managedOutletCodes.map((c) => this.normalizeCode(c)));
      for (const code of codes) {
        if (!allowed.has(code)) {
          throw new ForbiddenException(`Outlet ${code} is outside your management scope`);
        }
      }
    }

    const primary =
      input.primaryOutletCode != null && input.primaryOutletCode !== ""
        ? this.normalizeCode(input.primaryOutletCode)
        : codes[0]!;

    if (!codes.includes(primary)) {
      throw new BadRequestException("Primary outlet must be among assigned outlets");
    }

    const commercial = await this.prisma.commercialOutlet.findMany({
      where: {
        organizationId,
        satelliteKey: SATELLITE_KEY_FNB,
        OR: codes.map((code) => ({
          OR: [{ code }, { code: `FNB-${code}` }],
        })),
      },
    });
    const byOps = new Map<string, (typeof commercial)[number]>();
    for (const row of commercial) {
      byOps.set(this.normalizeCode(row.code), row);
    }
    const missing = codes.filter((c) => !byOps.has(c));
    if (missing.length > 0) {
      throw new BadRequestException(`Unknown F&B outlets: ${missing.join(", ")}`);
    }
    const inactive = codes.filter((c) => byOps.get(c)?.status !== CommercialOutletStatus.ACTIVE);
    if (inactive.length > 0) {
      throw new BadRequestException(`Inactive outlets: ${inactive.join(", ")}`);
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
            createdByUserId: actorUserId ?? null,
          },
        });
      }
    });

    const assignments = codes.map((code) => ({
      cpEmploymentId: employmentId,
      outletCode: code,
      isPrimary: code === primary,
    }));

    await this.sync.pushAssignments({
      organizationId,
      revision,
      assignments,
    });

    return this.listForEmployment(organizationId, employmentId);
  }

  async backfillFromFnbExport(
    organizationId: string,
    rows: Array<{ cpEmploymentId: string; outletCode: string; isPrimary: boolean }>,
  ) {
    let created = 0;
    for (const batch of this.batchByEmployment(rows)) {
      const { cpEmploymentId, items } = batch;
      const employment = await this.prisma.workforceEmployment.findFirst({
        where: { id: cpEmploymentId, organizationId },
      });
      if (!employment) continue;

      const codes = items.map((i) => this.normalizeCode(i.outletCode));
      const commercial = await this.prisma.commercialOutlet.findMany({
        where: {
          organizationId,
          satelliteKey: SATELLITE_KEY_FNB,
          OR: codes.flatMap((code) => [{ code }, { code: `FNB-${code}` }]),
        },
      });
      const byOps = new Map(commercial.map((r) => [this.normalizeCode(r.code), r]));
      const revision = Date.now();
      await this.prisma.$transaction(async (tx) => {
        for (const item of items) {
          const code = this.normalizeCode(item.outletCode);
          const outlet = byOps.get(code);
          if (!outlet) continue;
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
              revision,
            },
            update: {
              isPrimary: item.isPrimary,
              revision,
            },
          });
          created += 1;
        }
      });
    }
    return { upserted: created };
  }

  private *batchByEmployment(
    rows: Array<{ cpEmploymentId: string; outletCode: string; isPrimary: boolean }>,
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