import { replaceStaffOutletsOnCp } from "@/lib/cp-fnb-staff-outlet.client";
import {
  listAssignedStaffOutletIds,
  maxStaffOutletFnbCpRevision,
} from "@/lib/staff-outlet-access.service";
import { prisma } from "@/lib/prisma";

/** fnbSetting.key registry id (not a credential). */
const PENDING_ORCH_SYNC_SETTING = "staff_outlet_orch_pending_v1";

type PendingEntry = {
  staffId: string;
  fnbRevisionAtQueue: number;
  actorEmploymentId?: string | null;
  actorUserId?: string | null;
  elevated?: boolean;
};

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
        out.push({
          staffId: staffId.trim(),
          fnbRevisionAtQueue: rev,
          actorEmploymentId:
            (row as { actorEmploymentId?: string | null }).actorEmploymentId ?? null,
          actorUserId: (row as { actorUserId?: string | null }).actorUserId ?? null,
          elevated: (row as { elevated?: boolean }).elevated === true,
        });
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
  actor?: Pick<PendingEntry, "actorEmploymentId" | "actorUserId" | "elevated">,
): Promise<void> {
  const rev =
    fnbRevisionAtQueue ??
    (await maxStaffOutletFnbCpRevision(organizationId, staffId));
  const pending = await readPendingEntries(organizationId);
  const next = pending.filter((e) => e.staffId !== staffId);
  next.push({
    staffId,
    fnbRevisionAtQueue: rev,
    actorEmploymentId: actor?.actorEmploymentId ?? null,
    actorUserId: actor?.actorUserId ?? null,
    elevated: actor?.elevated === true,
  });
  await writePendingEntries(organizationId, next);
}

export async function flushStaffOutletOrchestratorPending(organizationId: string): Promise<void> {
  const pending = await readPendingEntries(organizationId);
  for (const entry of pending) {
    const hasActor =
      entry.elevated === true || entry.actorUserId || entry.actorEmploymentId;
    if (!hasActor) {
      continue;
    }
    await syncStaffOutletAssignmentsToOrchestrator(organizationId, entry.staffId, {
      elevated: entry.elevated === true,
      actorEmploymentId: entry.actorEmploymentId,
      actorUserId: entry.actorUserId,
      fnbClientRevision: entry.fnbRevisionAtQueue,
      preserveActorOnPending: true,
    });
  }
}

export type StaffOutletOrchSyncOptions = {
  actorEmploymentId?: string | null;
  actorUserId?: string | null;
  elevated?: boolean;
  fnbClientRevision?: number;
  preserveActorOnPending?: boolean;
};

export type StaffOutletOrchSyncResult = {
  ok: boolean;
  error?: string;
  skipped?: string;
  authRefused?: boolean;
};

function pendingActorFromOptions(
  options: StaffOutletOrchSyncOptions,
): Pick<PendingEntry, "actorEmploymentId" | "actorUserId" | "elevated"> {
  return {
    actorEmploymentId: options.actorEmploymentId ?? null,
    actorUserId: options.actorUserId ?? null,
    elevated: options.elevated === true,
  };
}

export async function syncStaffOutletAssignmentsToOrchestrator(
  organizationId: string,
  staffRosterId: string,
  options: StaffOutletOrchSyncOptions = {},
): Promise<StaffOutletOrchSyncResult> {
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
    await markStaffOutletOrchestratorPending(
      organizationId,
      staff.id,
      rev,
      options.preserveActorOnPending ? pendingActorFromOptions(options) : undefined,
    );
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
    if (message.includes("CP_STAFF_OUTLET_FORBIDDEN")) {
      return { ok: false, authRefused: true, error: "Forbidden" };
    }
    if (message.includes("ORCH_REVISION_NEWER")) {
      const pending = await readPendingEntries(organizationId);
      await writePendingEntries(
        organizationId,
        pending.filter((e) => e.staffId !== staff.id),
      );
      return { ok: false, skipped: "ORCH_REVISION_NEWER" };
    }
    if (message.includes("ORCHESTRATOR_UNAVAILABLE")) {
      await markStaffOutletOrchestratorPending(
        organizationId,
        staff.id,
        fnbClientRevision,
        options.preserveActorOnPending ? pendingActorFromOptions(options) : undefined,
      );
      return { ok: false, error: message };
    }
    await markStaffOutletOrchestratorPending(
      organizationId,
      staff.id,
      fnbClientRevision,
      options.preserveActorOnPending ? pendingActorFromOptions(options) : undefined,
    );
    return { ok: false, error: message };
  }
}