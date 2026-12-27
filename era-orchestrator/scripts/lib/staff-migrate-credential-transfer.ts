import type { PrismaClient } from "@era365/database";
import type { StaffMigrateConflictResolution } from "./staff-migrate-conflict-resolution.ts";
import { shouldKeepOrchestratorPasswordOnConflict } from "./staff-migrate-conflict-resolution.ts";
import { hasStaffSatelliteImportLabel } from "./staff-migrate-import-label.ts";
import { isStaffMigratePendingUserId } from "./staff-migrate-pending-user.ts";

const SSO_NO_PASSWORD = "sso:no-password";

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

  if (
    await hasStaffSatelliteImportLabel(orch, {
      userId: input.userId,
      satelliteKey: input.satelliteKey,
      satelliteUserId: input.row.id,
    })
  ) {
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
    }
    return { passwordConflicts: 0, conflicts };
  }

  if (primary === satelliteHash) {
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