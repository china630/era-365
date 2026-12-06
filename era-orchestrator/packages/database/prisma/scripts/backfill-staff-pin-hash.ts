/**
 * Backfill WorkforceEmployment.satelliteStaffPinHash from legacy plaintext.
 * Default: dry-run. Write only with --apply.
 * Prints counters only — never PIN values or employment ids that hold a PIN.
 *
 * Usage:
 *   npx tsx packages/database/prisma/scripts/backfill-staff-pin-hash.ts
 *   npx tsx packages/database/prisma/scripts/backfill-staff-pin-hash.ts --apply
 */
import { hashStaffPin, verifyStaffPin } from "@era/satellite-kit";
import { createPrismaClient, closePrismaPool } from "../prisma-client";

const BATCH = 200;

const WHERE = {
  satelliteStaffPin: { not: null },
  satelliteStaffPinHash: null,
} as const;

async function main() {
  const apply = process.argv.includes("--apply");
  const prisma = createPrismaClient();
  let total = 0;
  let migrated = 0;
  let skipped = 0;
  let failed = 0;

  try {
    let skip = 0;
    for (;;) {
      const rows = await prisma.workforceEmployment.findMany({
        where: WHERE,
        select: {
          id: true,
          satelliteStaffPin: true,
        },
        take: BATCH,
        ...(apply ? {} : { skip }),
        orderBy: { id: "asc" },
      });
      if (rows.length === 0) break;
      total += rows.length;

      for (const row of rows) {
        const plain = row.satelliteStaffPin?.trim();
        if (!plain) {
          skipped += 1;
          continue;
        }
        try {
          const pinHash = await hashStaffPin(plain);
          const ok = await verifyStaffPin(plain, pinHash);
          if (!ok) {
            failed += 1;
            continue;
          }
          if (apply) {
            await prisma.workforceEmployment.update({
              where: { id: row.id },
              data: {
                satelliteStaffPinHash: pinHash,
                satelliteStaffPin: null,
              },
            });
          }
          migrated += 1;
        } catch {
          failed += 1;
        }
      }

      if (rows.length < BATCH) break;
      if (!apply) skip += rows.length;
    }
  } finally {
    await prisma.$disconnect();
    await closePrismaPool();
  }

  process.stdout.write(
    JSON.stringify({
      mode: apply ? "apply" : "dry-run",
      total,
      migrated,
      skipped,
      failed,
    }) + "\n",
  );
}

main().catch((err) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
