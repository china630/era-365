import { configureSupportBff } from "@era/satellite-kit/support/bff-bindings";
import { prismaStaffUserSubOrControlPlane } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";

configureSupportBff({
  satelliteKey: "industry_auto_service",
  loadStaffUser: async ({ sub, organizationId }) => {
    const user = await prisma.user.findFirst({
      where: {
        organizationId,
        ...prismaStaffUserSubOrControlPlane(sub),
      },
      select: { organizationId: true, status: true, sessionVersion: true },
    });
    return user
      ? {
          organizationId: user.organizationId,
          active: user.status === "ACTIVE",
          sessionVersion: user.sessionVersion,
        }
      : null;
  },
});