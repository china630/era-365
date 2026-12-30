/**
 * Pre-migration: legacy CUID User.id must not throw against @db.Uuid controlPlaneUserId filter.
 */
import { prismaStaffUserSubOrControlPlane, runWithSatelliteTenant } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";

const ORG = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LEGACY_CUID = "cmummvsed0005sf6oyrn6kslk";

describe("legacy CUID user lookup (integration)", () => {
  it("findFirst by CUID sub does not hit Prisma UUID cast error", async () => {
    await runWithSatelliteTenant({ organizationId: ORG }, async () => {
      const role = await prisma.role.findFirst({ where: { organizationId: ORG } });
      if (!role) throw new Error("fixture role missing");
      await prisma.user.upsert({
        where: { organizationId_login: { organizationId: ORG, login: "legacy-cuid-it" } },
        create: {
          id: LEGACY_CUID,
          organizationId: ORG,
          login: "legacy-cuid-it",
          fullName: "Legacy",
          passwordHash: "x",
          roleId: role.id,
          status: "ACTIVE",
        },
        update: { status: "ACTIVE" },
      });
      const row = await prisma.user.findFirst({
        where: {
          organizationId: ORG,
          ...prismaStaffUserSubOrControlPlane(LEGACY_CUID),
        },
      });
      expect(row?.id).toBe(LEGACY_CUID);
    });
  });
});