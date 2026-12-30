import type { RosterOutletProjectionMeta } from "@/lib/staff-outlet-access.service";
import {
  syncStaffOutletAssignmentsToOrchestrator,
  type StaffOutletOrchSyncOptions,
} from "@/lib/staff-outlet-orch-notify.service";
import type { RosterOutletActor } from "@/lib/staff-outlet-roster-save-guard";

export type RosterOrchestratorSyncResult = {
  ok: boolean;
  authRefused?: boolean;
  orchUnavailable?: boolean;
  revisionConflict?: boolean;
  error?: string;
  status?: number;
};

export async function syncOrchestratorAfterRosterOutletChange(
  organizationId: string,
  staffRosterId: string,
  meta: RosterOutletProjectionMeta,
  actor: RosterOutletActor,
): Promise<RosterOrchestratorSyncResult> {
  if (!meta.assignmentsChanged) return { ok: true };

  const options: StaffOutletOrchSyncOptions = {
    actorEmploymentId: actor.actorEmploymentId,
    actorUserId: actor.actorUserId,
    elevated: actor.canManageAll,
    fnbClientRevision: meta.fnbMaxCpRevision,
    preserveActorOnPending: true,
  };

  const result = await syncStaffOutletAssignmentsToOrchestrator(
    organizationId,
    staffRosterId,
    options,
  );

  if (result.authRefused) {
    return { ok: false, authRefused: true, error: result.error ?? "Forbidden", status: 403 };
  }
  if (result.skipped === "ORCH_REVISION_NEWER") {
    return { ok: false, revisionConflict: true, error: "ORCH_REVISION_NEWER", status: 409 };
  }
  if (!result.ok && result.error?.includes("ORCHESTRATOR_UNAVAILABLE")) {
    return { ok: true, orchUnavailable: true };
  }
  if (!result.ok) {
    return { ok: false, error: result.error ?? "ORCH_SYNC_FAILED" };
  }
  return { ok: true };
}