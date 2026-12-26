import { prisma } from "@/lib/prisma";
import { requireRequestTenant } from "@/lib/request-tenant";

export async function findSessionUserWithRole(userId: string, organizationId?: string) {
  return prisma.user.findFirst({
    where: {
      ...(organizationId ? { organizationId } : {}),
      OR: [{ controlPlaneUserId: userId }, { id: userId }],
    },
    include: { role: true },
  });
}

export async function findDefaultTenantCheckInSettings() {
  const tenant = await requireRequestTenant();
  return {
    name: tenant.name,
    checkInRequiresQr: tenant.checkInRequiresQr,
    procedureCheckInMode: tenant.procedureCheckInMode,
  };
}
