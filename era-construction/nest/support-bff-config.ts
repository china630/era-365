import { configureSupportBff } from "@era/satellite-kit/support/bff-bindings";
import { prisma } from "@/lib/prisma";

configureSupportBff({
  satelliteKey: "industry_construction",
  loadStaffUser: async ({ sub, organizationId }) => {
    const user = await prisma.user.findFirst({
      where: {
        organizationId,
        OR: [{ controlPlaneUserId: sub }, { id: sub }],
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