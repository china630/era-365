#!/usr/bin/env npx tsx
/**
 * Read-only: organizations that would fail orchestrator quota assert once billing enforcement is live.
 * Requires DATABASE_URL for era_orchestrator (migrations applied).
 */
import { PrismaClient } from "@era365/database";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

const pool = new Pool({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool as unknown as never) });

async function main() {
  const orgs = await prisma.organization.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      name: true,
      billingStatus: true,
      organizationSubscription: {
        select: {
          currentTier: true,
          billingPeriodKey: true,
          monthlySpendAzn: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const blocked: Array<{ id: string; name: string; reason: string }> = [];
  for (const org of orgs) {
    if (org.billingStatus === "HARD_BLOCK") {
      blocked.push({ id: org.id, name: org.name, reason: "HARD_BLOCK" });
      continue;
    }
    if (org.billingStatus === "SOFT_BLOCK") {
      blocked.push({ id: org.id, name: org.name, reason: "SOFT_BLOCK" });
      continue;
    }
    if (!org.organizationSubscription) {
      blocked.push({ id: org.id, name: org.name, reason: "MISSING_SUBSCRIPTION" });
    }
  }

  console.log(`Organizations scanned: ${orgs.length}`);
  console.log(`Would fail quota assert: ${blocked.length}`);
  for (const row of blocked) {
    console.log(`${row.id}\t${row.reason}\t${row.name}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });