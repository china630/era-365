import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, UserRole } from "@era365/database";
import type { StaffMigrateConflictResolution } from "./staff-migrate-conflict-resolution.ts";
import { loadStaffMigrateConflictResolutionWithDefaults } from "./staff-migrate-conflict-resolution.ts";
import {
  ensureStaffCredentialClassFromSatelliteRole,
  staffCredentialClassForMigrateCreate,
} from "./staff-migrate-credential-class.ts";
import { transferSatellitePasswordToOrchestrator } from "./staff-migrate-credential-transfer.ts";
import {
  hasStaffSatelliteImportLabel,
  recordStaffSatelliteImportLabel,
} from "./staff-migrate-import-label.ts";
import {
  buildStaffSyntheticEmail,
  listStaffAliasClaimsForRow,
  normalizeStaffLoginAliasValue,
} from "./staff-migrate-identifier.ts";
import { STAFF_MIGRATE_PENDING_USER_ID } from "./staff-migrate-pending-user.ts";
import {
  detectCrossSatelliteStaffAliasConflicts,
  type PendingStaffAliasClaim,
} from "./staff-migrate-cross-satellite-preflight.ts";
import {
  resolveStaffMigrateSqlProfile,
  type SatelliteStaffRow,
} from "./staff-migrate-satellite-sql.ts";

export {
  detectCrossSatelliteStaffAliasConflicts,
  type PendingStaffAliasClaim,
} from "./staff-migrate-cross-satellite-preflight.ts";

export type StaffMigrateReport = {
  satelliteKey: string;
  dryRun: boolean;
  scanned: number;
  linked: number;
  createdUsers: number;
  membershipsEnsured: number;
  writeBackSatellite: number;
  passwordConflicts: number;
  aliasConflicts: number;
  aliases: number;
  skippedInactive: number;
  skippedNoLink: number;
  skippedAlreadyImported: number;
  conflicts: string[];
  aborted?: boolean;
  reason?: string;
};

/** @deprecated Name kept for deploy bundle exports; collects all pending (not yet imported) rows. */
export type NewStaffAliasClaim = PendingStaffAliasClaim;

export type StaffMigrateRunInput = {
  orchUrl: string;
  satDb: string;
  satelliteKey: string;
  dryRun: boolean;
  conflictResolution?: StaffMigrateConflictResolution;
  exitOnConflict?: boolean;
};

function createPrisma(url: string): PrismaClient {
  const pool = new Pool({ connectionString: url });
  return new PrismaClient({ adapter: new PrismaPg(pool as unknown as never) });
}

const SATELLITE_ROLE_TO_ORCH_MEMBERSHIP: Record<string, UserRole> = {
  BUSINESS_OWNER: UserRole.OWNER,
  ORG_OWNER: UserRole.OWNER,
  HOTEL_OWNER: UserRole.OWNER,
};

function mapSatelliteRoleToMembershipRole(
  roleCode: string | null | undefined,
): UserRole {
  const c = (roleCode ?? "").trim().toUpperCase();
  if (!c) return UserRole.USER;
  return SATELLITE_ROLE_TO_ORCH_MEMBERSHIP[c] ?? UserRole.USER;
}

async function resolveOrchUserId(
  orch: PrismaClient,
  satelliteKey: string,
  row: SatelliteStaffRow,
): Promise<string | null> {
  if (row.controlPlaneUserId) return row.controlPlaneUserId;

  if (row.cpEmploymentId) {
    const employment = await orch.workforceEmployment.findUnique({
      where: { id: row.cpEmploymentId },
      select: { platformUserId: true, organizationId: true },
    });
    if (employment?.organizationId === row.organizationId) {
      if (employment.platformUserId) return employment.platformUserId;
    }
  }

  const assignment = await orch.workforceAssignment.findFirst({
    where: {
      organizationId: row.organizationId,
      satelliteUserId: row.id,
      status: "ACTIVE",
      ...(satelliteKey !== "unknown" ? { satelliteKey } : {}),
    },
    select: { cpEmploymentId: true },
  });
  if (assignment?.cpEmploymentId) {
    const employment = await orch.workforceEmployment.findUnique({
      where: { id: assignment.cpEmploymentId },
      select: { platformUserId: true },
    });
    if (employment?.platformUserId) return employment.platformUserId;
  }

  const emailRaw = row.email?.trim().toLowerCase() ?? "";
  if (emailRaw.includes("@")) {
    const byEmail = await orch.user.findUnique({
      where: { email: emailRaw },
      select: { id: true },
    });
    if (byEmail) {
      const mem = await orch.organizationMembership.findUnique({
        where: {
          userId_organizationId: {
            userId: byEmail.id,
            organizationId: row.organizationId,
          },
        },
        select: { deletedAt: true },
      });
      if (mem && !mem.deletedAt) return byEmail.id;
    }
  }

  return null;
}

export async function collectNewStaffAliasClaimsForSatellite(
  input: Pick<StaffMigrateRunInput, "orchUrl" | "satDb" | "satelliteKey">,
): Promise<PendingStaffAliasClaim[]> {
  const orch = createPrisma(input.orchUrl);
  const sat = createPrisma(input.satDb);
  const profile = resolveStaffMigrateSqlProfile(input.satelliteKey);
  try {
    const rows =
      await sat.$queryRawUnsafe<SatelliteStaffRow[]>(profile.loadActiveStaffSql);
    const claims: PendingStaffAliasClaim[] = [];
    for (const row of rows) {
      if (row.status !== "ACTIVE") continue;
      const orchestratorUserId = await resolveOrchUserId(
        orch,
        input.satelliteKey,
        row,
      );
      if (orchestratorUserId) {
        const alreadyImported = await hasStaffSatelliteImportLabel(orch, {
          userId: orchestratorUserId,
          satelliteKey: input.satelliteKey,
          satelliteUserId: row.id,
        });
        if (alreadyImported) continue;
      }
      for (const spec of listStaffAliasClaimsForRow(row)) {
        claims.push({
          satelliteKey: input.satelliteKey,
          satelliteUserId: row.id,
          organizationId: row.organizationId,
          kind: spec.kind,
          normalizedValue: spec.normalizedValue,
          orchestratorUserId,
        });
      }
    }
    return claims;
  } finally {
    await orch.$disconnect();
    await sat.$disconnect();
  }
}

export async function runStaffCredentialMigrate(
  input: StaffMigrateRunInput,
): Promise<StaffMigrateReport> {
  const dryRun = input.dryRun;
  const satelliteKey = input.satelliteKey.trim();
  const conflictResolution =
    input.conflictResolution ?? loadStaffMigrateConflictResolutionWithDefaults();
  const exitOnConflict = input.exitOnConflict !== false;

  const orch = createPrisma(input.orchUrl);
  const sat = createPrisma(input.satDb);
  const profile = resolveStaffMigrateSqlProfile(satelliteKey);

  const report: StaffMigrateReport = {
    satelliteKey,
    dryRun,
    scanned: 0,
    linked: 0,
    createdUsers: 0,
    membershipsEnsured: 0,
    writeBackSatellite: 0,
    passwordConflicts: 0,
    aliasConflicts: 0,
    aliases: 0,
    skippedInactive: 0,
    skippedNoLink: 0,
    skippedAlreadyImported: 0,
    conflicts: [],
  };

  try {
    const rows =
      await sat.$queryRawUnsafe<SatelliteStaffRow[]>(profile.loadActiveStaffSql);
    report.scanned = rows.length;

    type ActivePlan = {
      row: SatelliteStaffRow;
      userId: string | null;
      willCreateUser: boolean;
      xfer: Awaited<ReturnType<typeof transferSatellitePasswordToOrchestrator>>;
      aliasPreflight: string[];
      alreadyImported: boolean;
    };

    const plans: ActivePlan[] = [];

    for (const row of rows) {
      if (row.status !== "ACTIVE") {
        report.skippedInactive += 1;
        continue;
      }

      const resolvedUserId = await resolveOrchUserId(orch, satelliteKey, row);
      const willCreateUser = !resolvedUserId;

      if (willCreateUser) {
        const xfer = await transferSatellitePasswordToOrchestrator(orch, {
          userId: STAFF_MIGRATE_PENDING_USER_ID,
          row,
          satelliteKey,
          dryRun: true,
          conflictResolution,
          pendingUserCreate: true,
        });
        plans.push({
          row,
          userId: null,
          willCreateUser: true,
          xfer,
          aliasPreflight: await preflightAliasClashes(orch, null, row),
          alreadyImported: false,
        });
        continue;
      }

      const userId = resolvedUserId!;
      const existing = await orch.user.findUnique({
        where: { id: userId },
        select: { id: true },
      });
      if (!existing) {
        report.skippedNoLink += 1;
        continue;
      }

      const alreadyImported = await hasStaffSatelliteImportLabel(orch, {
        userId,
        satelliteKey,
        satelliteUserId: row.id,
      });

      if (alreadyImported) {
        plans.push({
          row,
          userId,
          willCreateUser: false,
          xfer: { passwordConflicts: 0, conflicts: [] },
          aliasPreflight: [],
          alreadyImported: true,
        });
        continue;
      }

      const xfer = await transferSatellitePasswordToOrchestrator(orch, {
        userId,
        row,
        satelliteKey,
        dryRun: true,
        conflictResolution,
      });
      plans.push({
        row,
        userId,
        willCreateUser: false,
        xfer,
        aliasPreflight: await preflightAliasClashes(orch, userId, row),
        alreadyImported: false,
      });
    }

    for (const plan of plans) {
      report.passwordConflicts += plan.xfer.passwordConflicts;
      report.conflicts.push(...plan.xfer.conflicts);
      if (plan.aliasPreflight.length > 0) {
        report.aliasConflicts += plan.aliasPreflight.length;
        report.conflicts.push(...plan.aliasPreflight);
      }
    }

    if (exitOnConflict && report.passwordConflicts > 0) {
      report.aborted = true;
      report.reason =
        "password_conflicts — resolve before apply; no writes performed";
      return report;
    }
    if (exitOnConflict && report.aliasConflicts > 0) {
      report.aborted = true;
      report.reason =
        "alias_conflicts — resolve before apply; no writes performed";
      return report;
    }

    for (const plan of plans) {
      const row = plan.row;
      let userId = plan.userId;

      if (plan.willCreateUser) {
        const emailRaw = row.email?.trim().toLowerCase() ?? "";
        const email =
          emailRaw && emailRaw.includes("@")
            ? emailRaw
            : buildStaffSyntheticEmail({
                login: row.login,
                organizationId: row.organizationId,
              });
        if (!dryRun) {
          const created = await orch.user.create({
            data: {
              email,
              passwordHash: row.passwordHash.trim() || "sso:no-password",
              staffCredentialClass: staffCredentialClassForMigrateCreate(
                row.satelliteRoleCode,
              ),
            },
            select: { id: true },
          });
          userId = created.id;
          await ensureOrgMembershipForNewUser(orch, dryRun, userId, row, report);
          if (row.cpEmploymentId) {
            await linkEmploymentPlatformUser(orch, dryRun, row.cpEmploymentId, userId);
          }
          if (userId) {
            await ensureStaffCredentialClassFromSatelliteRole(orch, {
              userId,
              satelliteKey,
              satelliteUserId: row.id,
              satelliteRoleCode: row.satelliteRoleCode,
              dryRun: false,
            });
          }
          await transferSatellitePasswordToOrchestrator(orch, {
            userId: userId!,
            row,
            satelliteKey,
            dryRun: false,
            conflictResolution,
          });
          await upsertAliasesSafe(orch, false, userId!, row, report);
          if (!row.controlPlaneUserId) {
            await sat.$executeRawUnsafe(
              profile.writeBackControlPlaneUserIdSql,
              userId!,
              row.id,
            );
            report.writeBackSatellite += 1;
          }
          await recordStaffSatelliteImportLabel(orch, {
            userId: userId!,
            satelliteKey,
            satelliteUserId: row.id,
          });
          report.createdUsers += 1;
        } else {
          report.createdUsers += 1;
          report.membershipsEnsured += 1;
          report.linked += 1;
          report.aliases += row.login?.trim() ? 1 : 0;
          if (row.phone?.trim()) report.aliases += 1;
          if (!row.controlPlaneUserId) report.writeBackSatellite += 1;
          continue;
        }
      }

      if (!userId) continue;

      if (plan.alreadyImported) {
        report.skippedAlreadyImported += 1;
        continue;
      }

      report.linked += 1;

      await ensureStaffCredentialClassFromSatelliteRole(orch, {
        userId,
        satelliteKey,
        satelliteUserId: row.id,
        satelliteRoleCode: row.satelliteRoleCode,
        dryRun,
      });

      const xfer = await transferSatellitePasswordToOrchestrator(orch, {
        userId,
        row,
        satelliteKey,
        dryRun,
        conflictResolution,
      });
      report.conflicts.push(...xfer.conflicts);

      if (row.cpEmploymentId) {
        await linkEmploymentPlatformUser(orch, dryRun, row.cpEmploymentId, userId);
      }
      await upsertAliasesSafe(orch, dryRun, userId, row, report);

      if (!row.controlPlaneUserId) {
        if (!dryRun) {
          await sat.$executeRawUnsafe(
            profile.writeBackControlPlaneUserIdSql,
            userId,
            row.id,
          );
        }
        report.writeBackSatellite += 1;
      }

      if (!dryRun) {
        await recordStaffSatelliteImportLabel(orch, {
          userId,
          satelliteKey,
          satelliteUserId: row.id,
        });
      }
    }

    return report;
  } finally {
    await orch.$disconnect();
    await sat.$disconnect();
  }
}

async function preflightAliasClashes(
  orch: PrismaClient,
  userId: string | null,
  row: SatelliteStaffRow,
): Promise<string[]> {
  const out: string[] = [];
  const specs = [
    { kind: "LOGIN" as const, value: row.login },
    ...(row.phone?.trim() ? [{ kind: "PHONE" as const, value: row.phone }] : []),
  ];
  for (const spec of specs) {
    const normalizedValue = normalizeStaffLoginAliasValue(spec.kind, spec.value);
    const clash = await orch.userStaffLoginAlias.findUnique({
      where: {
        organizationId_kind_normalizedValue: {
          organizationId: row.organizationId,
          kind: spec.kind,
          normalizedValue,
        },
      },
      select: { userId: true },
    });
    if (!clash) continue;
    if (userId && clash.userId === userId) continue;
    const wanted = userId ?? "new-user";
    out.push(
      `${spec.kind}:${normalizedValue} org=${row.organizationId} held by ${clash.userId}, wanted ${wanted}`,
    );
  }
  return out;
}

async function upsertAliasesSafe(
  orch: PrismaClient,
  dryRun: boolean,
  userId: string,
  row: SatelliteStaffRow,
  report: { aliases: number; conflicts: string[] },
): Promise<void> {
  const specs = [
    { kind: "LOGIN" as const, value: row.login },
    ...(row.phone?.trim() ? [{ kind: "PHONE" as const, value: row.phone }] : []),
  ];

  for (const spec of specs) {
    const normalizedValue = normalizeStaffLoginAliasValue(spec.kind, spec.value);
    const clash = await orch.userStaffLoginAlias.findUnique({
      where: {
        organizationId_kind_normalizedValue: {
          organizationId: row.organizationId,
          kind: spec.kind,
          normalizedValue,
        },
      },
      select: { userId: true },
    });
    if (clash && clash.userId !== userId) {
      report.conflicts.push(
        `${spec.kind}:${normalizedValue} org=${row.organizationId} held by ${clash.userId}, wanted ${userId}`,
      );
      continue;
    }
    if (clash) continue;
    if (!dryRun) {
      await orch.userStaffLoginAlias.create({
        data: {
          userId,
          organizationId: row.organizationId,
          kind: spec.kind,
          normalizedValue,
        },
      });
    }
    report.aliases += 1;
  }
}

async function ensureOrgMembershipForNewUser(
  orch: PrismaClient,
  dryRun: boolean,
  userId: string,
  row: SatelliteStaffRow,
  report: { conflicts: string[]; membershipsEnsured: number },
): Promise<void> {
  const orgId = row.organizationId.trim();
  if (!orgId) {
    report.conflicts.push(`membership skipped: empty organizationId for user ${userId}`);
    return;
  }
  const org = await orch.organization.findUnique({
    where: { id: orgId },
    select: { id: true },
  });
  if (!org) {
    report.conflicts.push(
      `membership skipped: organization ${orgId} not found on control plane`,
    );
    return;
  }
  const existing = await orch.organizationMembership.findUnique({
    where: {
      userId_organizationId: { userId, organizationId: orgId },
    },
  });
  if (existing && !existing.deletedAt) return;
  if (!dryRun) {
    if (existing?.deletedAt) {
      console.warn(
        `membership deactivated user=${userId} org=${orgId} (not restored)`,
      );
      return;
    }
    await orch.organizationMembership.create({
      data: {
        userId,
        organizationId: orgId,
        role: mapSatelliteRoleToMembershipRole(row.satelliteRoleCode),
        isHome: true,
      },
    });
    report.membershipsEnsured += 1;
  }
}

async function linkEmploymentPlatformUser(
  orch: PrismaClient,
  dryRun: boolean,
  cpEmploymentId: string,
  platformUserId: string,
): Promise<void> {
  if (dryRun) return;
  await orch.workforceEmployment.updateMany({
    where: { id: cpEmploymentId, platformUserId: null },
    data: { platformUserId },
  });
}