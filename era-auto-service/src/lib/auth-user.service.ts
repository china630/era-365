import { prismaStaffUserSubOrControlPlane } from "@era/satellite-kit/auth/prisma-staff-sub-where";
import { prisma } from "@/lib/prisma";

export async function findUserWithRoleById(id: string, organizationId?: string) {
  return prisma.user.findFirst({
    where: {
      ...(organizationId ? { organizationId } : {}),
      ...prismaStaffUserSubOrControlPlane(id),
    },
    include: { role: true },
  });
}

export async function findUserProfileById(id: string, organizationId?: string) {
  return prisma.user.findFirst({
    where: {
      ...(organizationId ? { organizationId } : {}),
      ...prismaStaffUserSubOrControlPlane(id),
    },
    select: { id: true, login: true, email: true, fullName: true },
  });
}
