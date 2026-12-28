import type { PrismaClient } from "@era365/database";

const SSO_NO_PASSWORD = "sso:no-password";

type OrchImportDb = Pick<PrismaClient, "user" | "userStaffSatelliteImport">;

async function hasStaffSatelliteImportLabel(
  orch: OrchImportDb,
  input: { userId: string; label: string },
): Promise<boolean> {
  const label = input.label.trim();
  if (!label) return false;
  const row = await orch.userStaffSatelliteImport.findUnique({
    where: { userId_label: { userId: input.userId, label } },
    select: { id: true },
  });
  return Boolean(row);
}

async function recordStaffSatelliteImportLabel(
  orch: OrchImportDb,
  input: { userId: string; label: string },
): Promise<void> {
  const label = input.label.trim();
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

export async function transferSatellitePasswordToOrchestrator(
  orch: PrismaClient,
  input: {
    userId: string;
    row: { id: string; passwordHash: string };
    satelliteKey: string;
    dryRun: boolean;
  },
): Promise<{ passwordConflicts: number; conflicts: string[] }> {
  const conflicts: string[] = [];
  const satelliteHash = input.row.passwordHash.trim();
  const label = `satellite:${input.satelliteKey}:${input.row.id}`;

  if (!satelliteHash || satelliteHash === SSO_NO_PASSWORD) {
    return { passwordConflicts: 0, conflicts };
  }

  const existing = await orch.user.findUnique({
    where: { id: input.userId },
    select: { passwordHash: true },
  });
  if (!existing) {
    return { passwordConflicts: 0, conflicts };
  }

  const primary = existing.passwordHash?.trim() ?? "";

  if (await hasStaffSatelliteImportLabel(orch, { userId: input.userId, label })) {
    if (primary && primary !== satelliteHash) {
      conflicts.push(
        `password:one-time-transfer-done user=${input.userId} satellite=${input.row.id} orch-primary authoritative`,
      );
    }
    return { passwordConflicts: 0, conflicts };
  }

  if (!primary || primary === SSO_NO_PASSWORD) {
    if (!input.dryRun) {
      await orch.user.update({
        where: { id: input.userId },
        data: { passwordHash: satelliteHash },
      });
      await recordStaffSatelliteImportLabel(orch, {
        userId: input.userId,
        label,
      });
    }
    return { passwordConflicts: 0, conflicts };
  }

  if (primary === satelliteHash) {
    if (!input.dryRun) {
      await recordStaffSatelliteImportLabel(orch, {
        userId: input.userId,
        label,
      });
    }
    return { passwordConflicts: 0, conflicts };
  }

  conflicts.push(
    `password:conflict user=${input.userId} satellite=${input.row.id} orch-primary differs — stop and resolve`,
  );
  return { passwordConflicts: 1, conflicts };
}