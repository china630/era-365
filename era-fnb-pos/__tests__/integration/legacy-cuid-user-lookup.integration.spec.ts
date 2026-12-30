/**
 * Pre-migration: legacy CUID User.id must not throw against @db.Uuid controlPlaneUserId filter.
 * Self-contained — does not depend on other integration specs' fixtures.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { hashPassword } from "@era/satellite-kit/auth/password";
import { prismaStaffUserSubOrControlPlane, runWithSatelliteTenant } from "@era/satellite-kit";
import { prisma } from "@/lib/prisma";
import { ensureSystemFnbRoles, resolveFnbEdition } from "@/lib/auth/ensure-system-fnb-roles";
import { ROLE_CODES } from "@/lib/auth/permissions";

const LEGACY_CUID = "cmummvsed0005sf6oyrn6kslk";

/** Non–RFC-4122 variant UUID (version nibble 0) unique per org for global CP id uniqueness. */
function nonRfcControlPlaneUuid(organizationId: string): string {
  const hex = organizationId.replace(/-/g, "").slice(0, 12);
  return `00000000-0000-0000-0000-${hex}`;
}

async function deleteLegacyUserOutsideTenant(userId: string): Promise<void> {
  const root = path.resolve(__dirname, "../../..");
  const { Client } = createRequire(path.join(root, "packages/satellite-kit/package.json"))("pg");
  const pg = new Client({ connectionString: process.env.DATABASE_URL });
  await pg.connect();
  try {
    await pg.query("DELETE FROM users WHERE id = $1", [userId]);
  } finally {
    await pg.end();
  }
}

describe("legacy CUID user lookup (integration)", () => {
  let organizationId: string;
  let controlPlaneUserId: string;

  beforeAll(async () => {
    await deleteLegacyUserOutsideTenant(LEGACY_CUID);
    organizationId = randomUUID();
    controlPlaneUserId = nonRfcControlPlaneUuid(organizationId);
    await runWithSatelliteTenant({ organizationId }, async () => {
      await prisma.fnbOrgProfile.upsert({
        where: { organizationId },
        create: {
          organizationId,
          edition: "fnb",
          hotelMode: false,
          enabledPresets: [],
          waiterPinPacks: 1,
          activeModules: [],
          businessDayStart: "06:00",
        },
        update: {},
      });
      const edition = resolveFnbEdition("fnb");
      await ensureSystemFnbRoles(prisma, organizationId, edition);
      const managerRole = await prisma.role.findFirstOrThrow({
        where: { organizationId, code: ROLE_CODES.MANAGER },
      });
      const login = `legacy-cuid-${organizationId.slice(0, 8)}`;
      await prisma.user.create({
        data: {
          id: LEGACY_CUID,
          organizationId,
          login,
          fullName: "Legacy CUID user",
          passwordHash: await hashPassword("unused-fixture-password"),
          roleId: managerRole.id,
          controlPlaneUserId,
          status: "ACTIVE",
        },
      });
    });
  });

  it("findFirst by CUID sub does not hit Prisma UUID cast error", async () => {
    await runWithSatelliteTenant({ organizationId }, async () => {
      const row = await prisma.user.findFirst({
        where: {
          organizationId,
          ...prismaStaffUserSubOrControlPlane(LEGACY_CUID),
        },
      });
      expect(row?.id).toBe(LEGACY_CUID);
    });
  });

  it("findFirst by non-RFC controlPlane UUID sub does not hit Prisma UUID cast error", async () => {
    await runWithSatelliteTenant({ organizationId }, async () => {
      const row = await prisma.user.findFirst({
        where: {
          organizationId,
          ...prismaStaffUserSubOrControlPlane(controlPlaneUserId),
        },
      });
      expect(row?.id).toBe(LEGACY_CUID);
      expect(row?.controlPlaneUserId).toBe(controlPlaneUserId);
    });
  });
});