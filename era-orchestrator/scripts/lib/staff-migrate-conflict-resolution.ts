/**
 * Explicit per-row password conflict resolution for staff credential cutover.
 * Default: any orch/satellite hash mismatch aborts migration (no writes).
 *
 * Env STAFF_MIGRATE_CONFLICT_RESOLUTION — comma- or newline-separated tokens:
 *   keep-orch-password:satellite:<satelliteKey>:<satelliteUserId>
 *   keep-orch-password:orch:<orchestratorUserUuid>
 */

export type StaffMigrateConflictResolution = {
  keepOrchestratorPasswordSatellite: Set<string>;
  keepOrchestratorPasswordOrchUser: Set<string>;
};

function parseTokens(raw: string): StaffMigrateConflictResolution {
  const keepOrchestratorPasswordSatellite = new Set<string>();
  const keepOrchestratorPasswordOrchUser = new Set<string>();
  const parts = raw.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  for (const token of parts) {
    const mSat = token.match(
      /^keep-orch-password:satellite:([^:]+):(.+)$/i,
    );
    if (mSat) {
      keepOrchestratorPasswordSatellite.add(
        `${mSat[1].trim()}:${mSat[2].trim()}`,
      );
      continue;
    }
    const mOrch = token.match(/^keep-orch-password:orch:([0-9a-f-]{36})$/i);
    if (mOrch) {
      keepOrchestratorPasswordOrchUser.add(mOrch[1].toLowerCase());
    }
  }
  return { keepOrchestratorPasswordSatellite, keepOrchestratorPasswordOrchUser };
}

export function loadStaffMigrateConflictResolution(): StaffMigrateConflictResolution {
  const raw =
    process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION?.trim() ??
    process.env.STAFF_MIGRATE_KEEP_ORCH_PASSWORD?.trim() ??
    "";
  if (!raw) {
    return {
      keepOrchestratorPasswordSatellite: new Set(),
      keepOrchestratorPasswordOrchUser: new Set(),
    };
  }
  return parseTokens(raw);
}

export function shouldKeepOrchestratorPasswordOnConflict(
  resolution: StaffMigrateConflictResolution,
  input: {
    userId: string;
    satelliteKey: string;
    satelliteUserId: string;
  },
): boolean {
  if (
    resolution.keepOrchestratorPasswordOrchUser.has(
      input.userId.trim().toLowerCase(),
    )
  ) {
    return true;
  }
  const satKey = `${input.satelliteKey.trim()}:${input.satelliteUserId.trim()}`;
  return resolution.keepOrchestratorPasswordSatellite.has(satKey);
}

/** Built-in production rehearsal resolution (F&B FB_MANAGER); overridable via env. */
export const STAFF_MIGRATE_DEFAULT_CONFLICT_RESOLUTION =
  "keep-orch-password:satellite:industry_fnb_pos:cmummvsed0005sf6oyrn6kslk," +
  "keep-orch-password:orch:74f4397c-21e3-43ad-bb9f-74cc7b0faa6d";

export function loadStaffMigrateConflictResolutionWithDefaults(): StaffMigrateConflictResolution {
  const fromEnv = process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION?.trim();
  if (fromEnv) return parseTokens(fromEnv);
  if (process.env.STAFF_MIGRATE_SKIP_DEFAULT_CONFLICTS === "1") {
    return parseTokens("");
  }
  return parseTokens(STAFF_MIGRATE_DEFAULT_CONFLICT_RESOLUTION);
}