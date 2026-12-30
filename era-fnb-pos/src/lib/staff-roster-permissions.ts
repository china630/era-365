import { resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { effectiveRolePermissions, pinRoleToCode, type Permission } from "@/lib/auth/permissions";
import { findPinRoleByCode } from "@/lib/fnb-roles";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { prisma } from "@/lib/prisma";

export async function resolveStaffPermissionsForRoster(
  organizationId: string,
  staffRosterId: string,
): Promise<Permission[]> {
  const staff = await prisma.staffRoster.findFirst({
    where: { id: staffRosterId, organizationId, active: true },
    select: { pinRole: true },
  });
  if (!staff) return [];
  const profile = await getFnbOrgProfile(organizationId);
  const edition = resolveFnbEdition(profile.edition);
  const roleCode = pinRoleToCode(staff.pinRole);
  const role = await findPinRoleByCode(organizationId, roleCode);
  return role ? effectiveRolePermissions(role.code, role.permissionsJson, edition) : [];
}