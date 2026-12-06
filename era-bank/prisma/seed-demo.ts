/**
 * Bank ops lab demo — teller/manager/compliance users + demo branch id.
 * Never entrypoint / RUN_SEED. Use: npm run db:seed:demo
 */
import { randomBytes } from "crypto";
import { createSatelliteTenantExtension, hashPassword } from "@era/satellite-kit";
import { Prisma, PrismaClient } from "@prisma/client";
import {
  permissionsForRole,
  sanitizeLimitsJson,
  serializePermissions,
} from "../src/lib/auth/permissions";
import { BANK_PERMISSION_CATALOG_VERSION } from "../src/lib/auth/ensure-system-bank-roles";

const prisma = new PrismaClient().$extends(
  createSatelliteTenantExtension(Prisma as never) as never,
) as unknown as PrismaClient;

const DEMO_BRANCH_ID = "demo-branch-hq";

function resolveDemoPassword(): string {
  const fromEnv = process.env.BANK_DEMO_PASSWORD?.trim();
  if (fromEnv && fromEnv.length >= 8) return fromEnv;
  // Non-production lab only: generate once per seed run (never a fixed literal).
  return randomBytes(18).toString("base64url");
}

function requireBankOrgId(): string {
  const id =
    process.env.ERA_BANK_ORGANIZATION_ID?.trim() ||
    process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim() ||
    "";
  if (!id || id === "demo-org" || id === "demo-bank-org-001") {
    throw new Error(
      "ERA_BANK_ORGANIZATION_ID required for bank db:seed:demo; demo-org / demo-bank-org-001 are forbidden",
    );
  }
  return id;
}

const roles = [
  {
    code: "TELLER",
    name: "Teller",
    limitsJson: { maxDebitMinor: 500000, dailyPostingLimitAzn: 5000 },
  },
  {
    code: "BRANCH_MANAGER",
    name: "Branch manager",
    limitsJson: { maxDebitMinor: 5000000, dailyPostingLimitAzn: 50000 },
  },
  {
    code: "AML_OFFICER",
    name: "Compliance / AML",
    limitsJson: {},
  },
  {
    code: "CARDS_OFFICER",
    name: "Cards officer",
    limitsJson: {},
  },
  {
    code: "TREASURY_OFFICER",
    name: "Treasury officer",
    limitsJson: {},
  },
] as const;

const users = [
  {
    username: "teller-a",
    fullName: "Aysel Mammadova (Teller)",
    roleCode: "TELLER",
  },
  {
    username: "manager-b",
    fullName: "Rashad Aliyev (Branch manager)",
    roleCode: "BRANCH_MANAGER",
  },
  {
    username: "compliance",
    fullName: "Leyla Hasanova (Compliance)",
    roleCode: "AML_OFFICER",
  },
  {
    username: "cards-officer",
    fullName: "Orxan Quliyev (Cards)",
    roleCode: "CARDS_OFFICER",
  },
  {
    username: "treasury",
    fullName: "Nigar Suleymanova (Treasury)",
    roleCode: "TREASURY_OFFICER",
  },
] as const;

async function main() {
  const organizationId = requireBankOrgId();
  process.env.ERA_BANK_ORGANIZATION_ID = organizationId;
  process.env.ERA_SATELLITE_ORGANIZATION_ID = organizationId;
  const demoPassword = resolveDemoPassword();
  const passwordHash = await hashPassword(demoPassword);

  for (const role of roles) {
    const existing = await prisma.opsRole.findUnique({
      where: {
        organizationId_code: { organizationId, code: role.code },
      },
    });
    const templateJson = serializePermissions(permissionsForRole(role.code));
    const limits = sanitizeLimitsJson(role.limitsJson);

    if (!existing) {
      await prisma.opsRole.create({
        data: {
          organizationId,
          code: role.code,
          name: role.name,
          limitsJson: limits,
          permissionsJson: templateJson,
          isSystem: true,
          permissionCatalogVersion: BANK_PERMISSION_CATALOG_VERSION,
        },
      });
      continue;
    }

    let permissionsJson = existing.permissionsJson;
    try {
      if (!Array.isArray(JSON.parse(permissionsJson))) {
        permissionsJson = templateJson;
      }
    } catch {
      permissionsJson = templateJson;
    }

    await prisma.opsRole.update({
      where: { id: existing.id },
      data: {
        name: role.name,
        limitsJson: limits,
        permissionsJson,
        isSystem: true,
        permissionCatalogVersion: BANK_PERMISSION_CATALOG_VERSION,
      },
    });
  }

  for (const user of users) {
    const role = await prisma.opsRole.findUniqueOrThrow({
      where: {
        organizationId_code: { organizationId, code: user.roleCode },
      },
    });
    await prisma.opsUser.upsert({
      where: {
        organizationId_username: {
          organizationId,
          username: user.username,
        },
      },
      update: {
        fullName: user.fullName,
        passwordHash,
        branchId: DEMO_BRANCH_ID,
        opsRoleId: role.id,
        status: "ACTIVE",
      },
      create: {
        organizationId,
        username: user.username,
        fullName: user.fullName,
        passwordHash,
        branchId: DEMO_BRANCH_ID,
        opsRoleId: role.id,
        status: "ACTIVE",
      },
    });
  }

  console.log(`Seeded bank ops demo roles/users for org ${organizationId}`);
  console.log(
    process.env.BANK_DEMO_PASSWORD?.trim()
      ? "  demo password: from BANK_DEMO_PASSWORD"
      : "  demo password: generated for this run (set BANK_DEMO_PASSWORD to pin it; value not printed)",
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
