import { prisma } from "@/lib/prisma";

export function findUserWithRoleById(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    include: { role: true },
  });
}

export function findUserProfileById(userId: string, organizationId?: string) {
  return prisma.user.findFirst({
    where: {
      ...(organizationId ? { organizationId } : {}),
      OR: [{ controlPlaneUserId: userId }, { id: userId }],
    },
    select: { id: true, login: true, email: true, fullName: true },
  });
}
