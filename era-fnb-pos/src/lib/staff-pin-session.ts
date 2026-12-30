import {
  resolveLinkedStaffUserByCpEmployment,
  rosterPinSessionPrincipal,
  signSatelliteSession,
} from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { effectiveRolePermissions, pinRoleToCode } from "@/lib/auth/permissions";
import { findPinRoleByCode } from "@/lib/fnb-roles";
import { ensureFnbSystemRoles } from "@/lib/fnb-auth.service";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { clearStaffPinFailures } from "@/lib/labor-pin";

export async function mintStaffPinSession(input: {
  staff: {
    id: string;
    staffCode: string;
    fullName: string;
    pinRole: string;
    outletId: string | null;
    cpEmploymentId?: string | null;
  };
  organizationId: string;
  /** Active PIN session outlet (terminal or switched); falls back to staff.outletId. */
  sessionOutletId?: string | null;
}) {
  await clearStaffPinFailures(input.staff.id);
  const profile = await getFnbOrgProfile(input.organizationId);
  const edition = resolveFnbEdition(profile.edition);
  await ensureFnbSystemRoles(input.organizationId, edition);
  const roleCode = pinRoleToCode(input.staff.pinRole);
  const role = await findPinRoleByCode(input.organizationId, roleCode);
  const permissions = role
    ? effectiveRolePermissions(role.code, role.permissionsJson, edition)
    : [];
  const linkedUser = await resolveLinkedStaffUserByCpEmployment(
    prisma,
    input.organizationId,
    input.staff.cpEmploymentId,
  );
  const { sessionSub, sessionLogin } = rosterPinSessionPrincipal({
    rosterStaffId: input.staff.id,
    rosterStaffCode: input.staff.staffCode,
    linkedUser,
  });
  const sessionOutletId =
    input.sessionOutletId?.trim() || input.staff.outletId?.trim() || undefined;
  const token = await signSatelliteSession({
    sub: sessionSub,
    login: sessionLogin,
    role: roleCode,
    fullName: input.staff.fullName,
    organizationId: input.organizationId,
    permissions,
    pin: true,
    outletId: sessionOutletId,
  });
  return {
    token,
    roleCode,
    permissions,
    user: {
      id: input.staff.id,
      login: sessionLogin,
      fullName: input.staff.fullName,
      role: roleCode,
      organizationId: input.organizationId,
      outletId: sessionOutletId ?? null,
      pin: true as const,
      permissions,
    },
  };
}
