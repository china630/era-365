import { replaceStaffOutletsOnCp } from "@/lib/cp-fnb-staff-outlet.client";
import { listAssignedStaffOutletIds } from "@/lib/staff-outlet-access.service";
import { prisma } from "@/lib/prisma";

/** fnbSetting.key registry id (not a credential). */
const PENDING_ORCH_SYNC_SETTING = "staff_outlet_orch_pending_v1";

async function readPendingStaffIds(organizationId: string): Promise<string[]> {
  const row = await prisma.fnbSetting.findFirst({
    where: { organizationId, outletId: null, key: PENDING_ORCH_SYNC_SETTING },
    select: { valueJson: true },
  });
  const raw = row?.valueJson;
  if (!raw || typeof raw !== "object" || !("staffIds" in raw)) return [];
  const ids = (raw as { staffIds?: unknown }).staffIds;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
}

async function writePendingStaffIds(organizationId: string, staffIds: string[]): Promise<void> {
  const unique = [...new Set(staffIds)];
  const existing = await prisma.fnbSetting.findFirst({
    where: { organizationId, outletId: null, key: PENDING_ORCH_SYNC_SETTING },
    select: { id: true },
  });
  if (unique.length === 0) {
    if (existing) {
      await prisma.fnbSetting.delete({ where: { id: existing.id } });
    }
    return;
  }
  const valueJson = { staffIds: unique, updatedAt: new Date().toISOString() };
  if (existing) {
    await prisma.fnbSetting.update({ where: { id: existing.id }, data: { valueJson } });
  } else {
    await prisma.fnbSetting.create({
      data: { organizationId, key: PENDING_ORCH_SYNC_SETTING, valueJson },
    });
  }
}

export async function markStaffOutletOrchestratorPending(
  organizationId: string,
  staffId: string,
): Promise<void> {
  const pending = await readPendingStaffIds(organizationId);
  if (pending.includes(staffId)) return;
  await writePendingStaffIds(organizationId, [...pending, staffId]);
}

export async function flushStaffOutletOrchestratorPending(organizationId: string): Promise<void> {
  const pending = await readPendingStaffIds(organizationId);
  for (const staffId of pending) {
    await syncStaffOutletAssignmentsToOrchestratorQuiet(organizationId, staffId);
  }
}

/**
 * Push full desired staff-outlet set to orchestrator (never a single-outlet wipe).
 * Roster saves succeed locally when CP is down; pending queue retries later.
 */
export async function syncStaffOutletAssignmentsToOrchestratorQuiet(
  organizationId: string,
  staffRosterId: string,
): Promise<{ ok: boolean; error?: string }> {
  const staff = await prisma.staffRoster.findFirst({
    where: { id: staffRosterId, organizationId },
    select: { id: true, cpEmploymentId: true, outletId: true, organizationId: true },
  });
  if (!staff?.cpEmploymentId) return { ok: true };

  const assignedIds = await listAssignedStaffOutletIds(organizationId, staff.id);
  if (assignedIds.length === 0) return { ok: true };

  const outlets = await prisma.outlet.findMany({ where: { id: { in: assignedIds } } });
  const outletById = new Map(outlets.map((o) => [o.id, o]));
  const codes: string[] = [];
  for (const id of assignedIds) {
    const row = outletById.get(id);
    if (row) codes.push(row.code);
  }
  if (codes.length === 0) return { ok: true };

  let primaryId = staff.outletId ?? assignedIds[0]!;
  let primary = outletById.get(primaryId);
  if (!primary?.active) {
    const activePrimary = assignedIds.find((id) => outletById.get(id)?.active);
    if (activePrimary) {
      primaryId = activePrimary;
      primary = outletById.get(primaryId);
    }
  }
  if (!primary) {
    await markStaffOutletOrchestratorPending(organizationId, staff.id);
    return { ok: false, error: "NO_PRIMARY_OUTLET" };
  }

  try {
    await replaceStaffOutletsOnCp({
      employmentId: staff.cpEmploymentId,
      outletCodes: codes,
      primaryOutletCode: primary.code,
      organizationId,
      elevated: true,
    });
    const pending = await readPendingStaffIds(organizationId);
    await writePendingStaffIds(
      organizationId,
      pending.filter((id) => id !== staff.id),
    );
    return { ok: true };
  } catch (err) {
    await markStaffOutletOrchestratorPending(organizationId, staff.id);
    return { ok: false, error: err instanceof Error ? err.message : "ORCH_SYNC_FAILED" };
  }
}