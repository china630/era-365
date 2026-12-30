#!/usr/bin/env node
/**
 * Post migrate deploy: refuse start when SQL backfill left staff_outlet_access empty.
 * Orchestrator import runs in the Nest worker via managed secrets (not here).
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const rosterWithOutlet = await prisma.staffRoster.count({
    where: { outletId: { not: null }, active: true },
  });
  const accessRows = await prisma.staffOutletAccess.count();
  if (rosterWithOutlet > 0 && accessRows === 0) {
    console.error(
      "staff_outlet_access is empty but active roster rows have outlet_id — migration backfill did not run",
    );
    process.exit(1);
  }
  console.log(
    "staff_outlet_access guard ok; orchestrator backfill will run from Nest worker with managed secrets",
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());