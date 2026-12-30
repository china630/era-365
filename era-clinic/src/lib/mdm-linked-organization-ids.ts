import { PrismaClient } from "@prisma/client";

/**
 * Ops break-glass: distinct orgs with MDM-linked patients (does not use tenant extension).
 */
export async function discoverClinicOrganizationIdsFromPatientRefs(): Promise<string[]> {
  const prisma = new PrismaClient({ log: ["error"] });
  try {
    const rows = await prisma.$queryRaw<{ organizationId: string }[]>`
      SELECT DISTINCT "organizationId" AS "organizationId"
      FROM "PatientRef"
      WHERE "globalPersonId" IS NOT NULL
    `;
    return rows.map((r) => r.organizationId).filter(Boolean);
  } finally {
    await prisma.$disconnect();
  }
}