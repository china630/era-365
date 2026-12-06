/**
 * Upsert platform super-admin / ecosystem demo users in a satellite DB.
 * Creates every email from PLATFORM_SUPER_ADMIN_EMAILS with max admin role.
 *
 * Run from satellite root: npx tsx prisma/scripts/upsert-ecosystem-demo-user.ts
 *   [--reset-password] [--i-know-this-resets-prod]
 * Existing users: passwordHash preserved unless --reset-password.
 */
import { createRequire } from "node:module";

// Resolve relative to this file (not package.json) so ../../src/... stays under the satellite.
const require = createRequire(import.meta.url);
const { Prisma, PrismaClient } = require("@prisma/client") as typeof import("@prisma/client");
const {
  ecosystemDemoPassword,
  hashPassword,
  isProductionRuntime,
  platformSuperAdminEmails,
} = require("@era/satellite-kit") as typeof import("@era/satellite-kit");
const { ensureSystemClinicRoles } = require("../../src/lib/auth/ensure-system-clinic-roles") as typeof import("../../src/lib/auth/ensure-system-clinic-roles");
const { CLINIC_ROLE } = require("../../src/lib/clinic-roles") as typeof import("../../src/lib/clinic-roles");
const { createSatelliteTenantExtension } = require("@era/satellite-kit/tenancy") as typeof import("@era/satellite-kit/tenancy");

const adminRoleCode =
  process.env.ECOSYSTEM_DEMO_ADMIN_ROLE?.trim() || CLINIC_ROLE.CLINIC_ADMIN;
const fullName = process.env.ECOSYSTEM_DEMO_FULL_NAME ?? "Platform Super Admin";

function wantResetPassword(argv: readonly string[] = process.argv): boolean {
  if (!argv.includes("--reset-password")) return false;
  if (
    isProductionRuntime() &&
    !argv.includes("--i-know-this-resets-prod")
  ) {
    throw new Error(
      "In production, --reset-password also requires --i-know-this-resets-prod",
    );
  }
  return true;
}

function seedOrgId(): string {
  const id =
    process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim() ||
    process.env.ORGANIZATION_ID?.trim() ||
    "";
  if (!id || id === "demo-org") {
    throw new Error(
      "ERA_SATELLITE_ORGANIZATION_ID required; demo-org is forbidden",
    );
  }
  return id;
}

function resolveLogins(): string[] {
  const emails = [...platformSuperAdminEmails()];
  const extra = process.env.ECOSYSTEM_DEMO_LOGIN?.trim().toLowerCase();
  if (extra?.includes("@") && !emails.includes(extra)) {
    emails.push(extra);
  }
  return emails;
}

const prisma = new PrismaClient().$extends(
  createSatelliteTenantExtension(Prisma as never) as never,
) as unknown as InstanceType<typeof PrismaClient>;

async function main() {
  const organizationId = seedOrgId();
  await ensureSystemClinicRoles(prisma, organizationId);
  const resetPassword = wantResetPassword();

  const role =
    (await prisma.role.findFirst({
      where: { organizationId, code: adminRoleCode },
    })) ??
    (await prisma.role.findFirst({
      where: { organizationId, code: CLINIC_ROLE.CLINIC_ADMIN },
    }));
  if (!role) {
    throw new Error("CLINIC_ADMIN missing after ensureSystemClinicRoles");
  }

  let hash: string | null = null;
  async function ensureHash(): Promise<string> {
    if (!hash) hash = await hashPassword(ecosystemDemoPassword());
    return hash;
  }

  for (const login of resolveLogins()) {
    const existing = await prisma.user.findFirst({
      where: { organizationId, login },
    });
    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          email: login,
          fullName,
          roleId: role.id,
          status: "ACTIVE",
          isCrossSystem: true,
          ...(resetPassword ? { passwordHash: await ensureHash() } : {}),
        },
      });
    } else {
      await prisma.user.create({
        data: {
          organizationId,
          login,
          email: login,
          fullName,
          passwordHash: await ensureHash(),
          roleId: role.id,
          status: "ACTIVE",
          isCrossSystem: true,
        },
      });
    }
    console.info(
      `[demo-user] upserted ${login} (${role.code}${resetPassword ? ", password reset" : ""})`,
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
