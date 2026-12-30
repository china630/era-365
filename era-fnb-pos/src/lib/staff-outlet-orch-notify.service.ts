import { replaceStaffOutletsOnCp } from "@/lib/cp-fnb-staff-outlet.client";
import {
  listAssignedStaffOutletIds,
  maxStaffOutletFnbCpRevision,
} from "@/lib/staff-outlet-access.service";
import { prisma } from "@/lib/prisma";

/** fnbSetting.key registry id (not a credential). */
const PENDING_ORCH_SYNC_SETTING = "staff_outlet_orch_pending_v1";

type PendingEntry = { staffId: string; fnbRevisionAtQueue: number };

function parsePendingEntries(raw: unknown): PendingEntry[] {
  if (!raw || typeof raw !== "object") return [];
  const record = raw as { entries?: unknown; staffIds?: unknown };
  if (Array.isArray(record.entries)) {
    const out: PendingEntry[] = [];
    for (const row of record.entries) {
      if (!row || typeof row !== "object") continue;
      const staffId = (row as { staffId?: unknown }).staffId;
      const rev = (row as { fnbRevisionAtQueue?: unknown }).fnbRevisionAtQueue;
      if (typeof staffId === "string" && staffId.trim() && typeof rev === "number" && rev >= 0) {
        out.push({ staffId: staffId.trim(), fnbRevisionAtQueue: rev });
      }
    }
    return out;
  }
  if (Array.isArray(record.staffIds)) {
    return record.staffIds
      .filter((id): id is string => typeof id === "string" && Boolean(id.trim()))
      .map((staffId) => ({ staffId: staffId.trim(), fnbRevisionAtQueue: 0 }));
  }
  return [];
}

async function readPendingEntries(organizationId: string): Promise<PendingEntry[]> {
  const row = await prisma.fnbSetting.findFirst({
    where: { organizationId, outletId: null, key: PENDING_ORCH_SYNC_SETTING },
    select: { valueJson: true },
  });
  return parsePendingEntries(row?.valueJson);
}

async function writePendingEntries(organizationId: string, entries: PendingEntry[]): Promise<void> {
  const byStaff = new Map<string, PendingEntry>();
  for (const entry of entries) {
    byStaff.set(entry.staffId, entry);
  }
  const unique = [...byStaff.values()];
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
  const valueJson = { entries: unique, updatedAt: new Date().toISOString() };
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
  fnbRevisionAtQueue?: number,
): Promise<void> {
  const rev =
    fnbRevisionAtQueue ??
    (await maxStaffOutletFnbCpRevision(organizationId, staffId));
  const pending = await readPendingEntries(organizationId);
  const next = pending.filter((e) => e.staffId !== staffId);
  next.push({ staffId, fnbRevisionAtQueue: rev });
  await writePendingEntries(organizationId, next);
}

export async function flushStaffOutletOrchestratorPending(organizationId: string): Promise<void> {
  const pending = await readPendingEntries(organizationId);
  for (const entry of pending) {
    await syncStaffOutletAssignmentsToOrchestrator(organizationId, entry.staffId, {
      elevated: true,
      fnbClientRevision: entry.fnbRevisionAtQueue,
    });
  }
}

export type StaffOutletOrchSyncOptions = {
  actorEmploymentId?: string | null;
  actorUserId?: string | null;
  elevated?: boolean;
  /** F&B max cpRevision snapshot; orchestrator rejects when CP rows are newer. */
  fnbClientRevision?: number;
};

/**
 * Push full desired staff-outlet set to orchestrator (never a single-outlet wipe).
 * Roster saves succeed locally when CP is down; pending queue retries later.
 */
export async function syncStaffOutletAssignmentsToOrchestrator(
  organizationId: string,
  staffRosterId: string,
  options: StaffOutletOrchSyncOptions = {},
): Promise<{ ok: boolean; error?: string; skipped?: string }> {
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
    const rev = await maxStaffOutletFnbCpRevision(organizationId, staff.id);
    await markStaffOutletOrchestratorPending(organizationId, staff.id, rev);
    return { ok: false, error: "NO_PRIMARY_OUTLET" };
  }

  const fnbClientRevision =
    options.fnbClientRevision ??
    (await maxStaffOutletFnbCpRevision(organizationId, staff.id));

  if (!options.elevated && !options.actorUserId && !options.actorEmploymentId) {
    return { ok: false, error: "ACTOR_REQUIRED" };
  }

  try {
    await replaceStaffOutletsOnCp({
      employmentId: staff.cpEmploymentId,
      outletCodes: codes,
      primaryOutletCode: primary.code,
      organizationId,
      actorEmploymentId: options.actorEmploymentId ?? null,
      actorUserId: options.actorUserId ?? null,
      elevated: options.elevated === true,
      clientFnbRevision: fnbClientRevision,
    });
    const pending = await readPendingEntries(organizationId);
    await writePendingEntries(
      organizationId,
      pending.filter((e) => e.staffId !== staff.id),
    );
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : "ORCH_SYNC_FAILED";
    if (message.includes("ORCH_REVISION_NEWER")) {
      const pending = await readPendingEntries(organizationId);
      await writePendingEntries(
        organizationId,
        pending.filter((e) => e.staffId !== staff.id),
      );
      return { ok: true, skipped: "ORCH_REVISION_NEWER" };
    }
    await markStaffOutletOrchestratorPending(organizationId, staff.id, fnbClientRevision);
    return { ok: false, error: message };
  }
}

/** @deprecated Use syncStaffOutletAssignmentsToOrchestrator */
export async function syncStaffOutletAssignmentsToOrchestratorQuiet(
  organizationId: string,
  staffRosterId: string,
): Promise<{ ok: boolean; error?: string }> {
  return syncStaffOutletAssignmentsToOrchestrator(organizationId, staffRosterId, {
    elevated: true,
  });
}