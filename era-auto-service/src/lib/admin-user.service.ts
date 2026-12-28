import { assignUserRoleWithStaffCredentialSync } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";

export async function listOrganizationUsers(organizationId: string) {
  return prisma.user.findMany({
    where: { organizationId },
    orderBy: { login: "asc" },
    select: {
      id: true,
      login: true,
      fullName: true,
      status: true,
      role: { select: { code: true } },
    },
  });
}

export async function findOrganizationRoleByCode(organizationId: string, roleCode: string) {
  return prisma.role.findFirst({ where: { organizationId, code: roleCode } });
}

export async function findOrganizationUserWithRole(organizationId: string, userId: string) {
  return prisma.user.findFirst({
    where: { id: userId, organizationId },
    include: { role: { select: { id: true, code: true } } },
  });
}

export async function assignUserRole(userId: string, roleId: string) {
  await prisma.user.update({ where: { id: userId }, data: { roleId } });
}

export async function assignOrganizationUserRole(
  organizationId: string,
  userId: string,
  roleId: string,
  plainPassword?: string | null,
) {
  const user = await findOrganizationUserWithRole(organizationId, userId);
  if (!user) {
    throw Object.assign(new Error("User not found"), { status: 404 });
  }
  const role = await prisma.role.findFirst({ where: { id: roleId, organizationId } });
  if (!role) {
    throw Object.assign(new Error("Role not found"), { status: 400 });
  }
  await assignUserRoleWithStaffCredentialSync({
    organizationId,
    user: {
      id: user.id,
      login: user.login,
      controlPlaneUserId: user.controlPlaneUserId,
      role: { id: user.role.id, code: user.role.code },
    },
    nextRole: { id: role.id, code: role.code },
    plainPassword,
    assignLocal: async (uid, rid, extra) => {
      await prisma.user.update({
        where: { id: uid },
        data: {
          roleId: rid,
          ...(extra?.sessionVersion != null
            ? { sessionVersion: extra.sessionVersion }
            : {}),
        },
      });
    },
  });
}