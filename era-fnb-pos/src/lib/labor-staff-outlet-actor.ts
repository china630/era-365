import { prisma } from "@/lib/prisma";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { hasFnbPermissionBypass } from "@/lib/auth/permission-check";
import { findUserWithRoleById } from "@/lib/fnb-auth.service";
import { prismaStaffUserSubOrControlPlane, type SatelliteStaffSessionPayload } from "@era/satellite-kit";

export type StaffOutletActorContext = {
  canManageAll: boolean;
  actorEmploymentId: string | null;
};

export async function resolveStaffOutletActor(
  session: SatelliteStaffSessionPayload | null,
  targetCpEmploymentId: string,
  organizationId: string,
): Promise<StaffOutletActorContext | { error: string; status: number }> {
  const bypass =
    session &&
    hasFnbPermissionBypass({
      login: session.login,
      role: session.role,
      isOwner: session.isOwner === true,
      pin: session.pin === true,
    });
  const canManageAll =
    Boolean(bypass) || (session?.permissions ?? []).includes(PERMISSIONS.OUTLETS_MANAGE);

  if (canManageAll) {
    return { canManageAll: true, actorEmploymentId: null };
  }

  let actorEmploymentId: string | null = null;
  if (session?.pin === true) {
    const actorRoster = await prisma.staffRoster.findFirst({
      where: { id: session.sub?.trim() },
      select: { cpEmploymentId: true },
    });
    actorEmploymentId = actorRoster?.cpEmploymentId ?? null;
  } else if (session?.sub) {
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
    return { error: "Forbidden", status: 403 };
  }
  if (actorEmploymentId === targetCpEmploymentId) {
    return { error: "Cannot change your own outlet assignments", status: 403 };
  }

  const targetUser = await prisma.user.findFirst({
    where: { cpEmploymentId: targetCpEmploymentId, organizationId },
    select: { id: true },
  });
  if (targetUser) {
    const withRole = await findUserWithRoleById(targetUser.id, organizationId);
    if (withRole) {
      let perms: string[] = [];
      try {
        perms = JSON.parse(withRole.role.permissionsJson ?? "[]") as string[];
      } catch {
        perms = [];
      }
      if (
        withRole.role.code === "BUSINESS_OWNER" ||
        perms.includes(PERMISSIONS.OUTLETS_MANAGE)
      ) {
        return { error: "Cannot change outlet assignments for an admin", status: 403 };
      }
    }
  }

  return { canManageAll: false, actorEmploymentId };
}