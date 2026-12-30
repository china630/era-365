import { prismaStaffUserSubOrControlPlane } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";

export async function getUserWithRoleById(userId: string, organizationId?: string) {
  return prisma.user.findFirst({
    where: {
      ...(organizationId ? { organizationId } : {}),
      ...prismaStaffUserSubOrControlPlane(userId),
    },
    include: { role: true },
  });
}

export async function getUserProfileById(userId: string, organizationId?: string) {
  return prisma.user.findFirst({
    where: {
      ...(organizationId ? { organizationId } : {}),
      ...prismaStaffUserSubOrControlPlane(userId),
    },
    select: { id: true, login: true, email: true, fullName: true },
  });
}

export async function recordStaffLogin(data: {
  organizationId: string;
  userId: string;
  login: string;
  ipAddress: string | null;
  userAgent: string | null;
}) {
  return prisma.userLogin
    .create({
      data: {
        organizationId: data.organizationId,
        userId: data.userId,
        login: data.login,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
      },
    })
    .catch(() => undefined);
}
