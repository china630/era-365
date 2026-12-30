import { prisma } from "@/lib/prisma";
import { fnbOpsCodeFromCommercialCode } from "@/lib/commercial-outlet-materialize";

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

/** Idempotent CP → F&B projection. Replaces all rows per staff present in payload. */
export async function applyStaffOutletAccessSync(
  payload: StaffOutletAccessSyncPayload,
): Promise<{ applied: number; staffIds: string[] }> {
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

  const touchedStaffIds: string[] = [];

  for (const [cpEmploymentId, rows] of grouped) {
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

    const outletCodes = rows.map((r) =>
      fnbOpsCodeFromCommercialCode(r.outletCode),
    );
    const outlets = await prisma.outlet.findMany({
      where: { organizationId, code: { in: outletCodes } },
      select: { id: true, code: true, active: true },
    });
    const outletByCode = new Map(outlets.map((o) => [o.code, o]));

    await prisma.$transaction(async (tx) => {
      await tx.staffOutletAccess.deleteMany({
        where: { organizationId, staffId: staff.id },
      });
      let primarySet = false;
      for (const row of rows) {
        const code = fnbOpsCodeFromCommercialCode(row.outletCode);
        const outlet = outletByCode.get(code);
        if (!outlet?.active) continue;
        const isPrimary = row.isPrimary && !primarySet ? true : false;
        if (isPrimary) primarySet = true;
        await tx.staffOutletAccess.create({
          data: {
            organizationId,
            staffId: staff.id,
            outletId: outlet.id,
            isPrimary,
            cpRevision: revision,
          },
        });
      }
      if (!primarySet) {
        const first = await tx.staffOutletAccess.findFirst({
          where: { organizationId, staffId: staff.id },
          orderBy: { outletId: "asc" },
        });
        if (first) {
          await tx.staffOutletAccess.update({
            where: { id: first.id },
            data: { isPrimary: true },
          });
        }
      }
    });

    await syncPrimaryOutletMirror(organizationId, staff.id);
    touchedStaffIds.push(staff.id);
  }

  return { applied: touchedStaffIds.length, staffIds: touchedStaffIds };
}

export async function exportStaffOutletAccessForBackfill(organizationId: string) {
  const rows = await prisma.staffOutletAccess.findMany({
    where: { organizationId },
    include: {
      staff: { select: { cpEmploymentId: true } },
      outlet: { select: { code: true } },
    },
  });
  return rows
    .filter((r) => r.staff.cpEmploymentId)
    .map((r) => ({
      cpEmploymentId: r.staff.cpEmploymentId!,
      outletCode: r.outlet.code,
      isPrimary: r.isPrimary,
    }));
}