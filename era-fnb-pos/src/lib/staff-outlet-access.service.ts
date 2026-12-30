import { prisma } from "@/lib/prisma";
import {
  fnbOpsCodeFromCommercialCode,
  resolveFnbOutletForCommercialCode,
} from "@/lib/fnb-outlet-commercial-resolve";
import {
  normalizeOpsOutletCode,
  outletIsCpLinked,
  outletIsFnbOnly,
} from "@/lib/staff-outlet-registry";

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

/** All staff-outlet rows including disabled outlets (27.3.1 / 27.6.2). */
export async function listAssignedStaffOutletIds(
  organizationId: string,
  staffRosterId: string,
): Promise<string[]> {
  const rows = await prisma.staffOutletAccess.findMany({
    where: {
      organizationId,
      staffId: staffRosterId,
      staff: { active: true },
    },
    select: { outletId: true, isPrimary: true },
    orderBy: [{ isPrimary: "desc" }, { outletId: "asc" }],
  });
  return rows.map((r) => r.outletId);
}

export async function mergeOutletIdsKeepingDisabledAssignments(
  organizationId: string,
  staffRosterId: string,
  requestedOutletIds: string[],
): Promise<string[]> {
  const disabledAssigned = await prisma.staffOutletAccess.findMany({
    where: {
      organizationId,
      staffId: staffRosterId,
      outlet: { active: false },
    },
    select: { outletId: true },
  });
  const disabledIds = disabledAssigned.map((r) => r.outletId);
  return [...new Set([...requestedOutletIds, ...disabledIds])];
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
  /** All F&B POS commercial outlet ops codes in orchestrator (NAFTANI must not map to DISKO). */
  registryOpsCodes?: string[];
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

function registryOpsSet(codes: string[] | undefined): Set<string> {
  return new Set((codes ?? []).map((c) => normalizeOpsOutletCode(c)).filter(Boolean));
}

/** Outlets assigned in F&B with no CP materialize stamp (never auto-linked to another commercial code). */
export async function describeStaffOutletRegistryAlignment(
  organizationId: string,
  staffId: string,
  registryOpsCodes?: string[],
) {
  const registry = registryOpsSet(registryOpsCodes);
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
    fnbOnly: outletIsFnbOnly(r.outlet, registry),
  }));
}

export type RosterOutletProjectionMeta = {
  assignmentsChanged: boolean;
  fnbMaxCpRevision: number;
};

export async function maxStaffOutletFnbCpRevision(
  organizationId: string,
  staffId: string,
): Promise<number> {
  const agg = await prisma.staffOutletAccess.aggregate({
    where: { organizationId, staffId },
    _max: { cpRevision: true },
  });
  return agg._max.cpRevision ?? 0;
}

async function staffOutletAssignmentFingerprint(
  organizationId: string,
  staffId: string,
): Promise<string> {
  const rows = await prisma.staffOutletAccess.findMany({
    where: { organizationId, staffId },
    select: { outletId: true, isPrimary: true },
    orderBy: [{ outletId: "asc" }],
  });
  return JSON.stringify(rows.map((r) => ({ o: r.outletId, p: r.isPrimary })));
}

/** Dual write during transition: ensure projection row exists for roster primary outlet. */
export async function ensureStaffOutletProjectionForRoster(staff: {
  id: string;
  organizationId: string;
  outletId: string | null;
  cpEmploymentId: string | null;
}): Promise<RosterOutletProjectionMeta> {
  const emptyMeta = async (): Promise<RosterOutletProjectionMeta> => ({
    assignmentsChanged: false,
    fnbMaxCpRevision: await maxStaffOutletFnbCpRevision(staff.organizationId, staff.id),
  });
  if (!staff.outletId) return emptyMeta();
  const before = await staffOutletAssignmentFingerprint(staff.organizationId, staff.id);
  await prisma.$transaction(async (tx) => {
    await tx.staffOutletAccess.updateMany({
      where: { organizationId: staff.organizationId, staffId: staff.id },
      data: { isPrimary: false },
    });
    await tx.staffOutletAccess.upsert({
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
  });
  const after = await staffOutletAssignmentFingerprint(staff.organizationId, staff.id);
  const fnbMaxCpRevision = await maxStaffOutletFnbCpRevision(staff.organizationId, staff.id);
  return {
    assignmentsChanged: before !== after,
    fnbMaxCpRevision,
  };
}

/** Idempotent CP → F&B projection. Replaces all rows per staff present in payload. */
export async function applyStaffOutletAccessSync(
  payload: StaffOutletAccessSyncPayload,
): Promise<{
  applied: number;
  staffIds: string[];
  unmapped: StaffOutletSyncUnmapped[];
  missingStaff: string[];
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
  const missingStaff: string[] = [];
  const registry = registryOpsSet(payload.registryOpsCodes);

  for (const [cpEmploymentId, rows] of grouped) {
    const staff = staffByCp.get(cpEmploymentId);
    if (!staff) {
      missingStaff.push(cpEmploymentId);
      continue;
    }

    const resolvedRows: Array<{ outletId: string; isPrimary: boolean }> = [];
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
    const existingAccess = await prisma.staffOutletAccess.findMany({
      where: { organizationId, staffId: staff.id },
      include: {
        outlet: {
          select: { id: true, code: true, commercialRegistryCode: true },
        },
      },
    });
    const linkedToRemove = existingAccess.filter(
      (row) =>
        outletIsCpLinked(row.outlet, registry) && !targetOutletIds.has(row.outletId),
    );

    let primarySet = false;

    await prisma.$transaction(async (tx) => {
      if (linkedToRemove.length > 0) {
        await tx.staffOutletAccess.deleteMany({
          where: {
            id: { in: linkedToRemove.map((r) => r.id) },
          },
        });
      }
      await tx.staffOutletAccess.updateMany({
        where: { organizationId, staffId: staff.id },
        data: { isPrimary: false },
      });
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
          where: {
            organizationId,
            staffId: staff.id,
            outletId: firstId,
          },
          data: { isPrimary: true },
        });
        primarySet = true;
      }
    });

    await syncPrimaryOutletMirror(organizationId, staff.id);
    touchedStaffIds.push(staff.id);
  }

  return {
    applied: touchedStaffIds.length,
    staffIds: touchedStaffIds,
    unmapped,
    missingStaff,
  };
}

export async function applyOrchestratorBackfillRevisionsToFnb(
  organizationId: string,
  applied: Array<{ cpEmploymentId: string; outletCode: string; revision: number }>,
  skipped: Array<{
    cpEmploymentId: string;
    outletCode: string;
    reason: string;
    orchRevision?: number;
  }>,
): Promise<void> {
  const touches: Array<{ cpEmploymentId: string; outletCode: string; revision: number }> = [
    ...applied,
  ];
  for (const row of skipped) {
    if (row.reason === "ORCH_REVISION_NEWER" && row.orchRevision != null) {
      touches.push({
        cpEmploymentId: row.cpEmploymentId,
        outletCode: row.outletCode,
        revision: row.orchRevision,
      });
    }
  }
  if (touches.length === 0) return;

  const staffByCp = new Map<string, string>();
  const cpIds = [...new Set(touches.map((t) => t.cpEmploymentId))];
  const staffRows = await prisma.staffRoster.findMany({
    where: { organizationId, cpEmploymentId: { in: cpIds } },
    select: { id: true, cpEmploymentId: true },
  });
  for (const s of staffRows) {
    if (s.cpEmploymentId) staffByCp.set(s.cpEmploymentId, s.id);
  }

  const outlets = await prisma.outlet.findMany({
    where: { organizationId },
    select: { id: true, code: true },
  });
  const outletByCode = new Map(outlets.map((o) => [o.code, o.id]));

  for (const touch of touches) {
    const staffId = staffByCp.get(touch.cpEmploymentId);
    const outletId = outletByCode.get(touch.outletCode);
    if (!staffId || !outletId) continue;
    const row = await prisma.staffOutletAccess.findFirst({
      where: { organizationId, staffId, outletId },
      select: { cpRevision: true },
    });
    if (!row) continue;
    const nextRev = Math.max(row.cpRevision ?? 0, touch.revision);
    if (nextRev === row.cpRevision) continue;
    await prisma.staffOutletAccess.updateMany({
      where: { organizationId, staffId, outletId },
      data: { cpRevision: nextRev },
    });
  }
}

export async function reconcileZeroCpRevisionAfterOrchImport(
  organizationId: string,
): Promise<void> {
  const rows = await prisma.staffOutletAccess.findMany({
    where: { organizationId, cpRevision: 0 },
    include: { staff: { select: { cpEmploymentId: true } } },
  });
  const linked = rows.filter((r) => r.staff.cpEmploymentId);
  if (linked.length === 0) return;
  const staffIds = [...new Set(linked.map((r) => r.staffId))];
  for (const staffId of staffIds) {
    const maxRow = await prisma.staffOutletAccess.aggregate({
      where: { organizationId, staffId },
      _max: { cpRevision: true },
    });
    const max = maxRow._max.cpRevision ?? 0;
    if (max > 0) {
      await prisma.staffOutletAccess.updateMany({
        where: { organizationId, staffId, cpRevision: 0 },
        data: { cpRevision: max },
      });
      continue;
    }
    await prisma.staffOutletAccess.updateMany({
      where: { organizationId, staffId, cpRevision: 0 },
      data: { cpRevision: 1 },
    });
  }
}

export async function exportStaffOutletAccessForBackfill(
  organizationId: string,
  registryOpsCodes: string[] = [],
): Promise<{
  rows: Array<{
    cpEmploymentId: string;
    outletCode: string;
    isPrimary: boolean;
    cpRevision: number;
  }>;
  unlinkedStaff: Array<{ staffId: string; staffCode: string }>;
  fnbOnlyOutlets: Array<{ outletCode: string; outletName: string; assignmentCount: number }>;
}> {
  const registry = registryOpsSet(registryOpsCodes);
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
    if (!outletIsFnbOnly(r.outlet, registry)) continue;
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
        cpRevision: r.cpRevision ?? 0,
      })),
    unlinkedStaff: rosterWithoutCp.map((s) => ({
      staffId: s.id,
      staffCode: s.staffCode,
    })),
    fnbOnlyOutlets: [...fnbOnlyMap.values()],
  };
}