import { prismaStaffUserSubOrControlPlane } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";

export function findUserWithRoleById(userId: string, organizationId?: string) {
  return prisma.user.findFirst({
    where: {
      ...(organizationId ? { organizationId } : {}),
      ...prismaStaffUserSubOrControlPlane(userId),
    },
    include: { role: true },
  });
}

export function findUserProfileById(userId: string, organizationId?: string) {
  return prisma.user.findFirst({
    where: {
      ...(organizationId ? { organizationId } : {}),
      ...prismaStaffUserSubOrControlPlane(userId),
    },
    select: { id: true, login: true, email: true, fullName: true },
  });
}
