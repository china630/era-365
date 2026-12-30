#!/usr/bin/env npx tsx
/**
 * Read-only preflight: organizations likely to be rejected by orchestrator quota / billing assert.
 *
 * Run from repository root:
 *   cd /path/to/era-365
 *   source scripts/cloud/era-env.sh build   # sets DATABASE_URL → era_orchestrator test DB
 *   npx tsx era-orchestrator/scripts/quota-assert-preflight.ts
 *
 * Uses a READ ONLY SQL transaction. Does not mutate data.
 */
import { BillingStatus, PrismaClient, TariffTier } from "@era365/database";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { billingPeriodKeyBaku } from "../apps/api/src/billing/baku-billing.util";
import {
  DEFAULT_TIER_SPEND_CEILINGS_AZN,
  spendReachedTierCeiling,
} from "../apps/api/src/billing/tier-spend-ceiling";

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error("DATABASE_URL is required (use scripts/cloud/era-env.sh build)");
  process.exit(1);
}

const pool = new Pool({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool as unknown as never) });

type RiskRow = { id: string; name: string; reason: string; detail?: string };

async function main() {
  const periodKey = billingPeriodKeyBaku();
  const risks: RiskRow[] = [];

  await pool.query("BEGIN READ ONLY");
  try {
    const orgs = await prisma.organization.findMany({
        where: { deletedAt: null },
        select: {
          id: true,
          name: true,
          billingStatus: true,
          accumulatedBalance: true,
          billingPeriodKey: true,
          subscription: {
            select: {
              currentTier: true,
              isBlocked: true,
              billingCoveredUntil: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      });

      for (const org of orgs) {
        if (org.billingStatus === BillingStatus.HARD_BLOCK) {
          risks.push({
            id: org.id,
            name: org.name,
            reason: "HARD_BLOCK",
            detail: "assertEmployeeQuota and metered asserts call assertBillingNotHardBlocked",
          });
          continue;
        }

        if (org.subscription?.isBlocked) {
          risks.push({
            id: org.id,
            name: org.name,
            reason: "SUBSCRIPTION_BLOCKED",
            detail: "organization_subscriptions.is_blocked",
          });
        }

        const tier = org.subscription?.currentTier ?? TariffTier.TIER_0;
        const ceiling = DEFAULT_TIER_SPEND_CEILINGS_AZN[tier];
        let spend = Number(org.accumulatedBalance ?? 0);
        if (org.billingPeriodKey !== periodKey) spend = 0;
        if (spendReachedTierCeiling(spend, ceiling)) {
          risks.push({
            id: org.id,
            name: org.name,
            reason: "AT_SPEND_CEILING",
            detail: `tier=${tier} spend=${spend} ceiling=${ceiling} period=${periodKey}`,
          });
        }
      }

      console.log(`Organizations scanned: ${orgs.length}`);
      console.log(`Risk rows: ${risks.length}`);
      console.log(
        "Note: missing subscription defaults to TIER_0; SOFT_BLOCK alone is not listed (metered ops may still proceed until cap).",
      );
    for (const row of risks) {
      console.log(
        `${row.id}\t${row.reason}\t${row.name}${row.detail ? `\t${row.detail}` : ""}`,
      );
    }
  } finally {
    await pool.query("ROLLBACK");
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