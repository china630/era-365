/**
 * Upsert platform super-admin / ecosystem demo users in hotel DB.
 * Requires ERA_SATELLITE_ORGANIZATION_ID (demo-org forbidden). Manual only — not entrypoint.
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
const { createSatelliteTenantExtension } = require("@era/satellite-kit/tenancy") as typeof import("@era/satellite-kit/tenancy");

const { ROLE_CODES } = require("../../src/lib/auth/permissions") as typeof import("../../src/lib/auth/permissions");
const { ensureHotelAdminRole } = require("../../src/lib/auth/ensure-system-hotel-roles") as typeof import("../../src/lib/auth/ensure-system-hotel-roles");

const fullName = process.env.ECOSYSTEM_DEMO_FULL_NAME ?? "Platform Super Admin";
const adminRoleCode =
  process.env.ECOSYSTEM_DEMO_ADMIN_ROLE?.trim() || ROLE_CODES.HOTEL_ADMIN;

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

function requireSeedOrgId(): string {
  const id =
    process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim() ||
    process.env.ORGANIZATION_ID?.trim() ||
    "";
  if (!id || id === "demo-org" || id === "demo-clinic-org" || id === "demo-bank-org-001") {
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
  const organizationId = requireSeedOrgId();
  process.env.ERA_SATELLITE_ORGANIZATION_ID = organizationId;
  const resetPassword = wantResetPassword();
  const adminRole =
    adminRoleCode === ROLE_CODES.HOTEL_ADMIN
      ? await ensureHotelAdminRole(prisma, organizationId)
      : await (async () => {
          const { ensureSystemHotelRoles } = require("../../src/lib/auth/ensure-system-hotel-roles") as typeof import("../../src/lib/auth/ensure-system-hotel-roles");
          await ensureSystemHotelRoles(prisma, organizationId);
          const role = await prisma.role.findFirst({
            where: { organizationId, code: adminRoleCode },
          });
          if (!role) throw new Error(`Role ${adminRoleCode} missing after ensure`);
          return role;
        })();

  let hash: string | null = null;
  async function ensureHash(): Promise<string> {
    if (!hash) hash = await hashPassword(ecosystemDemoPassword());
    return hash;
  }

  for (const login of resolveLogins()) {
    const existing = await prisma.user.findUnique({
      where: { organizationId_login: { organizationId, login } },
    });
    if (existing) {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          email: login,
          fullName,
          roleId: adminRole.id,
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
          roleId: adminRole.id,
          status: "ACTIVE",
          isCrossSystem: true,
        },
      });
    }
    console.info(
      `[demo-user] upserted ${login} → ${adminRoleCode}${resetPassword ? " (password reset)" : ""}`,
    );
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
