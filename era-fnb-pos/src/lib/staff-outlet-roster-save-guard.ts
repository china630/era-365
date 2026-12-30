import { prismaStaffUserSubOrControlPlane, type SatelliteStaffSessionPayload } from "@era/satellite-kit";
import { denyUnlessAnyPermission } from "@/lib/auth/require";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { prisma } from "@/lib/prisma";
import { hasFnbPermissionBypass } from "@/lib/auth/permission-check";
import {
  resolveStaffOutletActor,
  type StaffOutletActorContext,
} from "@/lib/labor-staff-outlet-actor";

export type RosterStaffExisting = {
  id: string;
  outletId: string | null;
  cpEmploymentId: string | null;
};

export type RosterOutletActor = StaffOutletActorContext & {
  actorUserId: string | null;
};

export type RosterOutletSaveGate =
  | {
      ok: true;
      isNewStaff: boolean;
      outletMutation: boolean;
      actor?: RosterOutletActor;
    }
  | { ok: false; status: number; error: string };

export async function wouldRosterSaveChangeStaffOutlets(
  organizationId: string,
  staffId: string,
  currentRosterOutletId: string | null,
  requestedOutletId: string,
): Promise<boolean> {
  if (currentRosterOutletId !== requestedOutletId) return true;
  const primary = await prisma.staffOutletAccess.findFirst({
    where: { organizationId, staffId, isPrimary: true },
    select: { outletId: true },
  });
  if (!primary && requestedOutletId) return true;
  if (primary && primary.outletId !== requestedOutletId) return true;
  return false;
}

/** Before roster write: block existing-staff outlet mutations without staff-outlet manage + actor rules. */
export async function assertRosterSaveMayMutateStaffOutlets(
  session: SatelliteStaffSessionPayload | null,
  organizationId: string,
  existing: RosterStaffExisting | null,
  requestedOutletId: string,
): Promise<RosterOutletSaveGate> {
  if (!existing) {
    return { ok: true, isNewStaff: true, outletMutation: true };
  }

  const outletMutation = await wouldRosterSaveChangeStaffOutlets(
    organizationId,
    existing.id,
    existing.outletId,
    requestedOutletId,
  );
  if (!outletMutation) {
    return { ok: true, isNewStaff: false, outletMutation: false };
  }

  const denied = denyUnlessAnyPermission(session, [PERMISSIONS.STAFF_OUTLETS_MANAGE]);
  if (denied) {
    const err =
      denied.body && typeof denied.body === "object" && "error" in denied.body
        ? String((denied.body as { error: unknown }).error)
        : "Forbidden";
    return { ok: false, status: denied.status, error: err };
  }

  const actorUserId =
    session?.pin !== true && session?.sub?.trim() ? session.sub.trim() : null;

  if (existing.cpEmploymentId) {
    const actor = await resolveStaffOutletActor(
      session,
      existing.cpEmploymentId,
      organizationId,
    );
    if ("error" in actor) {
      return { ok: false, status: actor.status, error: actor.error };
    }
    return {
      ok: true,
      isNewStaff: false,
      outletMutation: true,
      actor: { ...actor, actorUserId },
    };
  }

  if (
    session &&
    hasFnbPermissionBypass({
      login: session.login,
      role: session.role,
      isOwner: session.isOwner === true,
      pin: session.pin === true,
    })
  ) {
    return {
      ok: true,
      isNewStaff: false,
      outletMutation: true,
      actor: { canManageAll: true, actorEmploymentId: null, actorUserId },
    };
  }
  let actorEmploymentId: string | null = null;
  if (session?.sub) {
    const user = await prisma.user.findFirst({
      where: {
        organizationId,
        ...prismaStaffUserSubOrControlPlane(session.sub),
      },
      select: { cpEmploymentId: true },
    });
    actorEmploymentId = user?.cpEmploymentId ?? null;
  }
  if (!actorEmploymentId) {
    return { ok: false, status: 403, error: "Forbidden" };
  }
  return {
    ok: true,
    isNewStaff: false,
    outletMutation: true,
    actor: { canManageAll: false, actorEmploymentId, actorUserId },
  };
}

export type StaffOutletProjectionSnapshot = {
  rosterOutletId: string | null;
  rows: Array<{
    outletId: string;
    isPrimary: boolean;
    cpRevision: number;
  }>;
};

export async function captureStaffOutletProjectionSnapshot(
  organizationId: string,
  staffId: string,
): Promise<StaffOutletProjectionSnapshot> {
  const roster = await prisma.staffRoster.findFirst({
    where: { id: staffId, organizationId },
    select: { outletId: true },
  });
  const rows = await prisma.staffOutletAccess.findMany({
    where: { organizationId, staffId },
    select: { outletId: true, isPrimary: true, cpRevision: true },
  });
  return {
    rosterOutletId: roster?.outletId ?? null,
    rows: rows.map((r) => ({
      outletId: r.outletId,
      isPrimary: r.isPrimary,
      cpRevision: r.cpRevision ?? 0,
    })),
  };
}

export async function restoreStaffOutletProjectionSnapshot(
  organizationId: string,
  staffId: string,
  snapshot: StaffOutletProjectionSnapshot,
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.staffRoster.update({
      where: { id: staffId },
      data: { outletId: snapshot.rosterOutletId },
    });
    await tx.staffOutletAccess.deleteMany({ where: { organizationId, staffId } });
    for (const row of snapshot.rows) {
      await tx.staffOutletAccess.create({
        data: {
          organizationId,
          staffId,
          outletId: row.outletId,
          isPrimary: row.isPrimary,
          cpRevision: row.cpRevision,
        },
      });
    }
  });
}