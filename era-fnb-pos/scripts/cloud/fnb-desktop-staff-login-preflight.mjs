#!/usr/bin/env node
/**
 * Read-only pre-deploy check before enabling desktop login+PIN (no legacy staff list).
 * Reports active roster rows without orchestrator employment link and ACTIVE desktop devices without outlet.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const staffMissingLink = await prisma.staffRoster.findMany({
    where: { active: true, cpEmploymentId: null },
    select: { id: true, staffCode: true, fullName: true, organizationId: true },
    take: 50,
  });
  const devicesMissingOutlet = await prisma.fnbDesktopDevice.findMany({
    where: { status: "ACTIVE", outletId: null },
    select: { id: true, name: true, installId: true, organizationId: true },
    take: 50,
  });

  const staffTotal = await prisma.staffRoster.count({
    where: { active: true, cpEmploymentId: null },
  });
  const deviceTotal = await prisma.fnbDesktopDevice.count({
    where: { status: "ACTIVE", outletId: null },
  });

  console.log(
    JSON.stringify(
      {
        activeStaffWithoutCpEmployment: { total: staffTotal, sample: staffMissingLink },
        activeDesktopDevicesWithoutOutlet: { total: deviceTotal, sample: devicesMissingOutlet },
      },
      null,
      2,
    ),
  );

  if (staffTotal > 0 || deviceTotal > 0) {
    console.error(
      "fnb-desktop-staff-login-preflight: fix linked employments and desktop outlet binding before cutting over login+PIN",
    );
    process.exit(1);
  }
  console.log("fnb-desktop-staff-login-preflight ok");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());