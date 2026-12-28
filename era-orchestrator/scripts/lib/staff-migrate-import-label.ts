import type { PrismaClient } from "@era365/database";

export function staffSatelliteImportLabel(
  satelliteKey: string,
  satelliteUserId: string,
): string {
  return `satellite:${satelliteKey.trim()}:${satelliteUserId.trim()}`;
}

export async function hasStaffSatelliteImportLabel(
  orch: Pick<PrismaClient, "userStaffSatelliteImport">,
  input: { userId: string; satelliteKey: string; satelliteUserId: string },
): Promise<boolean> {
  const label = staffSatelliteImportLabel(
    input.satelliteKey,
    input.satelliteUserId,
  );
  const row = await orch.userStaffSatelliteImport.findUnique({
    where: { userId_label: { userId: input.userId, label } },
    select: { id: true },
  });
  return Boolean(row);
}

export async function recordStaffSatelliteImportLabel(
  orch: Pick<PrismaClient, "userStaffSatelliteImport">,
  input: { userId: string; satelliteKey: string; satelliteUserId: string },
): Promise<void> {
  const label = staffSatelliteImportLabel(
    input.satelliteKey,
    input.satelliteUserId,
  );
  if (!label) return;
  const existing = await orch.userStaffSatelliteImport.findUnique({
    where: { userId_label: { userId: input.userId, label } },
    select: { id: true },
  });
  if (existing) return;
  await orch.userStaffSatelliteImport.create({
    data: { userId: input.userId, label },
  });
}