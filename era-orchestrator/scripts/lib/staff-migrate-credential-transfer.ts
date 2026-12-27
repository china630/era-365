import type { PrismaClient } from "@era365/database";
import type { StaffMigrateConflictResolution } from "./staff-migrate-conflict-resolution.ts";
import { shouldKeepOrchestratorPasswordOnConflict } from "./staff-migrate-conflict-resolution.ts";
import { isStaffMigratePendingUserId } from "./staff-migrate-pending-user.ts";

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

export function isSsoNoPasswordSatelliteHash(passwordHash: string | null | undefined): boolean {
  const h = passwordHash?.trim() ?? "";
  return !h || h === SSO_NO_PASSWORD;
}

export async function transferSatellitePasswordToOrchestrator(
  orch: PrismaClient,
  input: {
    userId: string;
    row: { id: string; passwordHash: string };
    satelliteKey: string;
    dryRun: boolean;
    conflictResolution?: StaffMigrateConflictResolution;
    pendingUserCreate?: boolean;
  },
): Promise<{ passwordConflicts: number; conflicts: string[] }> {
  const conflicts: string[] = [];
  const satelliteHash = input.row.passwordHash.trim();
  const label = `satellite:${input.satelliteKey}:${input.row.id}`;
  const resolution = input.conflictResolution;

  if (isStaffMigratePendingUserId(input.userId) || input.pendingUserCreate) {
    if (isSsoNoPasswordSatelliteHash(satelliteHash)) {
      return { passwordConflicts: 0, conflicts };
    }
    return { passwordConflicts: 0, conflicts };
  }

  if (isSsoNoPasswordSatelliteHash(satelliteHash)) {
    const existingUser = await orch.user.findUnique({
      where: { id: input.userId },
      select: { id: true },
    });
    if (!existingUser) {
      return { passwordConflicts: 0, conflicts };
    }
    if (!(await hasStaffSatelliteImportLabel(orch, { userId: input.userId, label }))) {
      if (!input.dryRun) {
        await recordStaffSatelliteImportLabel(orch, {
          userId: input.userId,
          label,
        });
      }
    }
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

  if (
    resolution &&
    shouldKeepOrchestratorPasswordOnConflict(resolution, {
      userId: input.userId,
      satelliteKey: input.satelliteKey,
      satelliteUserId: input.row.id,
    })
  ) {
    if (!input.dryRun) {
      await recordStaffSatelliteImportLabel(orch, {
        userId: input.userId,
        label,
      });
    }
    conflicts.push(
      `password:resolved-keep-orch user=${input.userId} satellite=${input.row.id}`,
    );
    return { passwordConflicts: 0, conflicts };
  }

  conflicts.push(
    `password:conflict user=${input.userId} satellite=${input.row.id} orch-primary differs — stop and resolve`,
  );
  return { passwordConflicts: 1, conflicts };
}