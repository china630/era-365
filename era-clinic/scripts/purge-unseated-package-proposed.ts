/**
 * One-shot, idempotent cleanup of old in-package FIXED sessions that were
 * stored as PROPOSED with no cabin. Do not run against production from CI.
 *
 * Predicate: inPackage, status PROPOSED, schedulingMode FIXED, resourceId null,
 * scheduledAt before today (Asia/Baku). Today's checkout-morning holds stay.
 *
 * Refuses to run unless PURGE_UNSEATED_PACKAGE_PROPOSED=1.
 *
 *   PURGE_UNSEATED_PACKAGE_PROPOSED=1 npx tsx scripts/purge-unseated-package-proposed.ts
 */
import { PrismaClient } from "@prisma/client";
import { todayBakuYmd } from "../src/lib/baku-day";

async function main() {
  if (process.env.PURGE_UNSEATED_PACKAGE_PROPOSED !== "1") {
    console.error(
      "Refusing to run. Set PURGE_UNSEATED_PACKAGE_PROPOSED=1. Do not point this at production.",
    );
    process.exitCode = 1;
    return;
  }
  const prisma = new PrismaClient();
  try {
    const todayStart = new Date(`${todayBakuYmd()}T00:00:00+04:00`);
    const rows = await prisma.procedureOrder.findMany({
      where: {
        inPackage: true,
        status: "PROPOSED",
        schedulingMode: "FIXED",
        resourceId: null,
        scheduledAt: { lt: todayStart },
      },
      select: { id: true },
    });
    const ids = rows.map((row) => row.id);
    if (ids.length === 0) {
      console.log("purge-unseated-package-proposed: 0 rows");
      return;
    }
    await prisma.procedureOrderSite.deleteMany({ where: { procedureOrderId: { in: ids } } });
    await prisma.procedureAllocation.deleteMany({ where: { procedureOrderId: { in: ids } } });
    await prisma.resourceBooking.deleteMany({ where: { procedureOrderId: { in: ids } } });
    const deleted = await prisma.procedureOrder.deleteMany({ where: { id: { in: ids } } });
    console.log(`purge-unseated-package-proposed: deleted ${deleted.count}`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
