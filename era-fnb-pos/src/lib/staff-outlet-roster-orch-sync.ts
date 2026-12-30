import type { SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { prisma } from "@/lib/prisma";
import { resolveStaffOutletActor } from "@/lib/labor-staff-outlet-actor";
import type { RosterOutletProjectionMeta } from "@/lib/staff-outlet-access.service";
import { syncStaffOutletAssignmentsToOrchestrator } from "@/lib/staff-outlet-orch-notify.service";

/**
 * After roster save: push outlet assignments to orchestrator only when outlets changed
 * and the caller may manage staff outlets (api:staff.outlets.manage).
 */
export async function tryOrchestratorSyncAfterRosterSave(
  session: SatelliteStaffSessionPayload | null,
  staffId: string,
  meta: RosterOutletProjectionMeta,
): Promise<void> {
  if (!meta.assignmentsChanged) return;
  if (denyUnlessAnyPermission(session, [PERMISSIONS.STAFF_OUTLETS_MANAGE])) return;

  const staff = await prisma.staffRoster.findFirst({
    where: { id: staffId },
    select: { id: true, organizationId: true, cpEmploymentId: true },
  });
  if (!staff?.cpEmploymentId) return;

  const actor = await resolveStaffOutletActor(
    session,
    staff.cpEmploymentId,
    staff.organizationId,
  );
  if ("error" in actor) return;

  const actorUserId =
    session?.pin !== true && session?.sub?.trim() ? session.sub.trim() : null;

  void syncStaffOutletAssignmentsToOrchestrator(staff.organizationId, staff.id, {
    actorEmploymentId: actor.actorEmploymentId,
    actorUserId,
    elevated: actor.canManageAll,
    fnbClientRevision: meta.fnbMaxCpRevision,
  }).catch(() => undefined);
}