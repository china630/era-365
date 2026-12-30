import { prisma } from "@/lib/prisma";
import {
  fnbOpsCodeFromCommercialCode,
  resolveFnbOutletForCommercialCode,
} from "@/lib/fnb-outlet-commercial-resolve";

export async function hasStaffOutletAccess(
  organizationId: string,
  staffRosterId: string,
  outletId: string,
): Promise<boolean> {
  const org = organizationId.trim();
  const staffId = staffRosterId.trim();
  const outlet = outletId.trim();
  if (!org || !staffId || !outlet) return false;

  const row = await prisma.staffOutletAccess.findFirst({
    where: {
      organizationId: org,
      staffId,
      outletId: outlet,
      outlet: { active: true },
      staff: { active: true },
    },
    select: { id: true },
  });
  return Boolean(row);
}

export async function listActiveStaffOutletIds(
  organizationId: string,
  staffRosterId: string,
): Promise<string[]> {
  const rows = await prisma.staffOutletAccess.findMany({
    where: {
      organizationId,
      staffId: staffRosterId,
      outlet: { active: true },
      staff: { active: true },
    },
    select: { outletId: true, isPrimary: true },
    orderBy: [{ isPrimary: "desc" }, { outletId: "asc" }],
  });
  return rows.map((r) => r.outletId);
}

export async function syncPrimaryOutletMirror(
  organizationId: string,
  staffRosterId: string,
): Promise<void> {
  const primary = await prisma.staffOutletAccess.findFirst({
    where: { organizationId, staffId: staffRosterId, isPrimary: true },
    select: { outletId: true },
  });
  const fallback = await prisma.staffOutletAccess.findFirst({
    where: { organizationId, staffId: staffRosterId },
    select: { outletId: true },
    orderBy: { outletId: "asc" },
  });
  const outletId = primary?.outletId ?? fallback?.outletId ?? null;
  await prisma.staffRoster.update({
    where: { id: staffRosterId },
    data: { outletId },
  });
}

export type StaffOutletAccessSyncRow = {
  cpEmploymentId: string;
  outletCode: string;
  isPrimary: boolean;
};

export type StaffOutletAccessSyncPayload = {
  organizationId: string;
  revision: number;
  assignments: StaffOutletAccessSyncRow[];
};

export class StaffOutletAccessStaleSyncError extends Error {
  readonly code = "STALE_SYNC" as const;
  constructor() {
    super("Stale staff-outlet sync revision");
    this.name = "StaffOutletAccessStaleSyncError";
  }
}

export type StaffOutletSyncUnmapped = {
  commercialCode: string;
  opsCode: string;
  reason: string;
  cpEmploymentId: string;
};

/** Outlets assigned in F&B with no CP materialize stamp (never auto-linked to another commercial code). */
export async function describeStaffOutletRegistryAlignment(
  organizationId: string,
  staffId: string,
) {
  const rows = await prisma.staffOutletAccess.findMany({
    where: { organizationId, staffId },
    include: {
      outlet: {
        select: {
          id: true,
          code: true,
          name: true,
          active: true,
          commercialRegistryCode: true,
        },
      },
    },
    orderBy: [{ isPrimary: "desc" }, { outlet: { code: "asc" } }],
  });
  return rows.map((r) => ({
    outletId: r.outletId,
    code: r.outlet.code,
    name: r.outlet.name,
    active: r.outlet.active,
    isPrimary: r.isPrimary,
    fnbOnly: !r.outlet.commercialRegistryCode?.trim(),
  }));
}

/** Dual write during transition: ensure projection row exists for roster primary outlet. */
export async function ensureStaffOutletProjectionForRoster(staff: {
  id: string;
  organizationId: string;
  outletId: string | null;
  cpEmploymentId: string | null;
}): Promise<void> {
  if (!staff.outletId) return;
  await prisma.staffOutletAccess.upsert({
    where: {
      organizationId_staffId_outletId: {
        organizationId: staff.organizationId,
        staffId: staff.id,
        outletId: staff.outletId,
      },
    },
    create: {
      organizationId: staff.organizationId,
      staffId: staff.id,
      outletId: staff.outletId,
      isPrimary: true,
      cpRevision: 0,
    },
    update: { isPrimary: true },
  });
}

/** Idempotent CP → F&B projection. Replaces all rows per staff present in payload. */
export async function applyStaffOutletAccessSync(
  payload: StaffOutletAccessSyncPayload,
): Promise<{
  applied: number;
  staffIds: string[];
  unmapped: StaffOutletSyncUnmapped[];
}> {
  const organizationId = payload.organizationId.trim();
  if (!organizationId) throw new Error("organizationId required");
  const revision = payload.revision;
  if (!Number.isFinite(revision) || revision < 0) {
    throw new Error("revision required");
  }

  const staffByCp = new Map<
    string,
    { id: string; cpEmploymentId: string | null }
  >();
  const cpIds = [
    ...new Set(
      payload.assignments
        .map((a) => a.cpEmploymentId.trim())
        .filter(Boolean),
    ),
  ];
  if (cpIds.length > 0) {
    const staffRows = await prisma.staffRoster.findMany({
      where: { organizationId, cpEmploymentId: { in: cpIds } },
      select: { id: true, cpEmploymentId: true },
    });
    for (const s of staffRows) {
      if (s.cpEmploymentId) staffByCp.set(s.cpEmploymentId, s);
    }
  }

  const grouped = new Map<string, StaffOutletAccessSyncRow[]>();
  for (const row of payload.assignments) {
    const cp = row.cpEmploymentId.trim();
    if (!cp) continue;
    const list = grouped.get(cp) ?? [];
    list.push(row);
    grouped.set(cp, list);
  }

  for (const [cpEmploymentId] of grouped) {
    const staff = staffByCp.get(cpEmploymentId);
    if (!staff) continue;
    const currentMax = await prisma.staffOutletAccess.aggregate({
      where: { organizationId, staffId: staff.id },
      _max: { cpRevision: true },
    });
    const maxRev = currentMax._max.cpRevision ?? 0;
    if (revision < maxRev) {
      throw new StaffOutletAccessStaleSyncError();
    }
  }

  const touchedStaffIds: string[] = [];
  const unmapped: StaffOutletSyncUnmapped[] = [];

  for (const [cpEmploymentId, rows] of grouped) {
    const staff = staffByCp.get(cpEmploymentId);
    if (!staff) continue;

    const resolvedRows: Array<{ outletId: string; isPrimary: boolean }> = [];
    const opsCodesInPayload = [
      ...new Set(rows.map((r) => fnbOpsCodeFromCommercialCode(r.outletCode))),
    ];
    for (const row of rows) {
      const hit = await resolveFnbOutletForCommercialCode(organizationId, row.outletCode);
      if (!hit.ok) {
        unmapped.push({
          commercialCode: hit.commercialCode,
          opsCode: hit.opsCode,
          reason: hit.reason,
          cpEmploymentId,
        });
        continue;
      }
      resolvedRows.push({ outletId: hit.outletId, isPrimary: row.isPrimary });
    }

    const targetOutletIds = new Set(resolvedRows.map((r) => r.outletId));
    const attemptedOutlets = await prisma.outlet.findMany({
      where: {
        organizationId,
        OR: [
          { code: { in: opsCodesInPayload } },
          {
            commercialRegistryCode: {
              in: rows.map((r) => r.outletCode.trim().toUpperCase()).filter(Boolean),
            },
          },
        ],
      },
      select: { id: true },
    });
    const attemptedOutletIds = attemptedOutlets.map((o) => o.id);
    let primarySet = false;

    await prisma.$transaction(async (tx) => {
      if (attemptedOutletIds.length > 0) {
        await tx.staffOutletAccess.deleteMany({
          where: {
            organizationId,
            staffId: staff.id,
            outletId: {
              in: attemptedOutletIds.filter((id) => !targetOutletIds.has(id)),
            },
          },
        });
      }
      for (const row of resolvedRows) {
        const isPrimary = row.isPrimary && !primarySet;
        if (isPrimary) primarySet = true;
        const existing = await tx.staffOutletAccess.findFirst({
          where: {
            organizationId,
            staffId: staff.id,
            outletId: row.outletId,
          },
        });
        if (existing) {
          await tx.staffOutletAccess.update({
            where: { id: existing.id },
            data: { isPrimary, cpRevision: revision },
          });
        } else {
          await tx.staffOutletAccess.create({
            data: {
              organizationId,
              staffId: staff.id,
              outletId: row.outletId,
              isPrimary,
              cpRevision: revision,
            },
          });
        }
      }
      if (!primarySet && resolvedRows.length > 0) {
        const firstId = resolvedRows[0]!.outletId;
        await tx.staffOutletAccess.updateMany({
          where: { organizationId, staffId: staff.id },
          data: { isPrimary: false },
        });
        await tx.staffOutletAccess.updateMany({
          where: {
            organizationId,
            staffId: staff.id,
            outletId: firstId,
          },
          data: { isPrimary: true },
        });
      }
    });

    await syncPrimaryOutletMirror(organizationId, staff.id);
    touchedStaffIds.push(staff.id);
  }

  return { applied: touchedStaffIds.length, staffIds: touchedStaffIds, unmapped };
}

export async function exportStaffOutletAccessForBackfill(organizationId: string): Promise<{
  rows: Array<{ cpEmploymentId: string; outletCode: string; isPrimary: boolean }>;
  unlinkedStaff: Array<{ staffId: string; staffCode: string }>;
  fnbOnlyOutlets: Array<{ outletCode: string; outletName: string; assignmentCount: number }>;
}> {
  const rows = await prisma.staffOutletAccess.findMany({
    where: { organizationId },
    include: {
      staff: { select: { id: true, staffCode: true, cpEmploymentId: true } },
      outlet: {
        select: { code: true, name: true, commercialRegistryCode: true },
      },
    },
  });
  const rosterWithoutCp = await prisma.staffRoster.findMany({
    where: { organizationId, cpEmploymentId: null, outletId: { not: null } },
    select: { id: true, staffCode: true },
  });
  const fnbOnlyMap = new Map<string, { outletCode: string; outletName: string; assignmentCount: number }>();
  for (const r of rows) {
    if (r.outlet.commercialRegistryCode?.trim()) continue;
    const key = r.outlet.code;
    const prev = fnbOnlyMap.get(key);
    fnbOnlyMap.set(key, {
      outletCode: r.outlet.code,
      outletName: r.outlet.name,
      assignmentCount: (prev?.assignmentCount ?? 0) + 1,
    });
  }

  return {
    rows: rows
      .filter((r) => r.staff.cpEmploymentId)
      .map((r) => ({
        cpEmploymentId: r.staff.cpEmploymentId!,
        outletCode: r.outlet.code,
        isPrimary: r.isPrimary,
      })),
    unlinkedStaff: rosterWithoutCp.map((s) => ({
      staffId: s.id,
      staffCode: s.staffCode,
    })),
    fnbOnlyOutlets: [...fnbOnlyMap.values()],
  };
}