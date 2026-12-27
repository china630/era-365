/**
 * Explicit per-row password conflict resolution for staff credential cutover.
 *
 * Env STAFF_MIGRATE_CONFLICT_RESOLUTION — comma/newline tokens:
 *   keep-orch-password:satellite:<satelliteKey>:<satelliteUserId>:<orchestratorUserUuid>
 *
 * Default (rehearsal-approved): single F&B FB_MANAGER row only — not broad orch-user scope.
 */

export type StaffMigrateKeepOrchPasswordTriple = {
  satelliteKey: string;
  satelliteUserId: string;
  orchestratorUserId: string;
};

export type StaffMigrateConflictResolution = {
  keepOrchestratorPasswordTriples: StaffMigrateKeepOrchPasswordTriple[];
};

const DEFAULT_KEEP_ORCH_PASSWORD_TRIPLE: StaffMigrateKeepOrchPasswordTriple = {
  satelliteKey: "industry_fnb_pos",
  satelliteUserId: "cmummvsed0005sf6oyrn6kslk",
  orchestratorUserId: "74f4397c-21e3-43ad-bb9f-74cc7b0faa6d",
};

function parseTokens(raw: string): StaffMigrateConflictResolution {
  const keepOrchestratorPasswordTriples: StaffMigrateKeepOrchPasswordTriple[] =
    [];
  const parts = raw.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  for (const token of parts) {
    const mTriple = token.match(
      /^keep-orch-password:satellite:([^:]+):([^:]+):([0-9a-f-]{36})$/i,
    );
    if (mTriple) {
      keepOrchestratorPasswordTriples.push({
        satelliteKey: mTriple[1].trim(),
        satelliteUserId: mTriple[2].trim(),
        orchestratorUserId: mTriple[3].trim().toLowerCase(),
      });
      continue;
    }
    const mLegacyPair = token.match(
      /^keep-orch-password:satellite:([^:]+):([^:]+)$/i,
    );
    if (mLegacyPair) {
      keepOrchestratorPasswordTriples.push({
        satelliteKey: mLegacyPair[1].trim(),
        satelliteUserId: mLegacyPair[2].trim(),
        orchestratorUserId: "",
      });
    }
  }
  return { keepOrchestratorPasswordTriples };
}

export function loadStaffMigrateConflictResolution(): StaffMigrateConflictResolution {
  const raw =
    process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION?.trim() ??
    process.env.STAFF_MIGRATE_KEEP_ORCH_PASSWORD?.trim() ??
    "";
  if (!raw) {
    return { keepOrchestratorPasswordTriples: [] };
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
  const userId = input.userId.trim().toLowerCase();
  const satelliteKey = input.satelliteKey.trim();
  const satelliteUserId = input.satelliteUserId.trim();
  for (const triple of resolution.keepOrchestratorPasswordTriples) {
    if (
      triple.satelliteKey === satelliteKey &&
      triple.satelliteUserId === satelliteUserId
    ) {
      if (!triple.orchestratorUserId) {
        return false;
      }
      return triple.orchestratorUserId === userId;
    }
  }
  return false;
}

export function loadStaffMigrateConflictResolutionWithDefaults(): StaffMigrateConflictResolution {
  const fromEnv = process.env.STAFF_MIGRATE_CONFLICT_RESOLUTION?.trim();
  if (fromEnv) return parseTokens(fromEnv);
  if (process.env.STAFF_MIGRATE_SKIP_DEFAULT_CONFLICTS === "1") {
    return { keepOrchestratorPasswordTriples: [] };
  }
  return { keepOrchestratorPasswordTriples: [DEFAULT_KEEP_ORCH_PASSWORD_TRIPLE] };
}