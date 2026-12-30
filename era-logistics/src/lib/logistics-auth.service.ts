import {
  authenticateUnifiedIndustryStaffLogin,
  executeSatelliteSsoExchange,
  satelliteRuntimeConfig,
  prismaStaffUserSubOrControlPlane,
} from "@era/satellite-kit";
import type { SsoExchangeBody } from "@era/satellite-kit";
import { SAT_STAFF_SERVICE } from "@/lib/sat-bff-config";
import { prisma } from "@/lib/prisma";

export async function authenticateLogisticsStaffLogin(request: Request) {
  return authenticateUnifiedIndustryStaffLogin({
    request,
    prisma,
    isShared: satelliteRuntimeConfig().deploymentTopology === "SHARED",
    satelliteKey: SAT_STAFF_SERVICE,
  });
}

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

export async function executeLogisticsSsoExchange(
  body: SsoExchangeBody & { financeRole: string },
) {
  return executeSatelliteSsoExchange(body, prisma);
}
