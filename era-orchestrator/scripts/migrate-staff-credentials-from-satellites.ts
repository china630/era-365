/**
 * Idempotent backfill: satellite staff password hashes + login/phone → orchestrator User + aliases.
 *
 * Usage:
 *   npx tsx scripts/migrate-staff-credentials-from-satellites.ts --dry-run
 *   npx tsx scripts/migrate-staff-credentials-from-satellites.ts --apply
 *
 * Env:
 *   DATABASE_URL — orchestrator / control plane
 *   STAFF_MIGRATE_SATELLITE_DATABASE_URL — satellite ops DB
 *   STAFF_MIGRATE_SATELLITE_KEY — e.g. industry_clinic (SQL profile + assignment filter)
 */
import "dotenv/config";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, UserRole } from "@era365/database";
import {
  buildStaffSyntheticEmail,
  normalizeStaffLoginAliasValue,
} from "../apps/api/src/auth/staff-identifier.util";
import { transferSatellitePasswordToOrchestrator } from "./lib/staff-migrate-credential-transfer";
import {
  resolveStaffMigrateSqlProfile,
  type SatelliteStaffRow,
} from "./lib/staff-migrate-satellite-sql";

const dryRun =
  process.argv.includes("--dry-run") || !process.argv.includes("--apply");
const satDb = process.env.STAFF_MIGRATE_SATELLITE_DATABASE_URL?.trim();
const satelliteKey = process.env.STAFF_MIGRATE_SATELLITE_KEY?.trim() ?? "unknown";
const orchUrl = process.env.DATABASE_URL?.trim();

if (!satDb || !orchUrl) {
  console.error("Set DATABASE_URL and STAFF_MIGRATE_SATELLITE_DATABASE_URL");
  process.exit(1);
}

function createPrisma(url: string): PrismaClient {
  const pool = new Pool({ connectionString: url });
  return new PrismaClient({ adapter: new PrismaPg(pool as unknown as never) });
}

const orch = createPrisma(orchUrl);
const sat = createPrisma(satDb);
const profile = resolveStaffMigrateSqlProfile(satelliteKey);

async function loadSatelliteUsers(): Promise<SatelliteStaffRow[]> {
  return sat.$queryRawUnsafe<SatelliteStaffRow[]>(profile.loadActiveStaffSql);
}

async function writeBackControlPlaneUserId(
  satelliteUserId: string,
  platformUserId: string,
): Promise<void> {
  await sat.$executeRawUnsafe(
    profile.writeBackControlPlaneUserIdSql,
    platformUserId,
    satelliteUserId,
  );
}

/** Explicit orch membership only — no substring admin/owner elevation. */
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

async function ensureOrgMembershipForNewUser(
  userId: string,
  organizationId: string,
  membershipRole: UserRole,
  report: { conflicts: string[]; membershipsEnsured: number },
): Promise<void> {
  const orgId = organizationId.trim();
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
      userId_organizationId: { userId, organizationId },
    },
  });
  if (existing && !existing.deletedAt) return;
  if (!dryRun) {
    if (existing?.deletedAt) {
      console.warn(
        `membership deactivated user=${userId} org=${organizationId} (not restored)`,
      );
      return;
    }
    await orch.organizationMembership.create({
      data: {
        userId,
        organizationId: orgId,
        role: membershipRole,
        isHome: true,
      },
    });
    report.membershipsEnsured += 1;
  }
}

async function resolveOrchUserId(row: SatelliteStaffRow): Promise<string | null> {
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
      ...(satelliteKey !== "unknown"
        ? { satelliteKey }
        : {}),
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

async function linkEmploymentPlatformUser(
  cpEmploymentId: string,
  platformUserId: string,
): Promise<void> {
  if (dryRun) return;
  await orch.workforceEmployment.updateMany({
    where: { id: cpEmploymentId, platformUserId: null },
    data: { platformUserId },
  });
}

async function upsertAliasesSafe(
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

async function main() {
  const rows = await loadSatelliteUsers();
  const report = {
    satelliteKey,
    dryRun,
    scanned: rows.length,
    linked: 0,
    createdUsers: 0,
    membershipsEnsured: 0,
    writeBackSatellite: 0,
    passwordConflicts: 0,
    aliases: 0,
    skippedInactive: 0,
    skippedNoLink: 0,
    conflicts: [] as string[],
  };

  type ActivePlan = {
    row: SatelliteStaffRow;
    userId: string | null;
    willCreateUser: boolean;
    xfer: Awaited<ReturnType<typeof transferSatellitePasswordToOrchestrator>>;
  };

  const plans: ActivePlan[] = [];

  for (const row of rows) {
    if (row.status !== "ACTIVE") {
      report.skippedInactive += 1;
      continue;
    }

    let userId = await resolveOrchUserId(row);
    const willCreateUser = !userId;
    if (!userId) {
      userId = "__dry_run_new__";
    }

    if (userId === "__dry_run_new__") {
      const xfer = await transferSatellitePasswordToOrchestrator(orch, {
        userId: "__dry_run_new__",
        row,
        satelliteKey,
        dryRun: true,
      });
      plans.push({ row, userId: null, willCreateUser: true, xfer });
      continue;
    }

    const existing = await orch.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!existing) {
      report.skippedNoLink += 1;
      continue;
    }

    const xfer = await transferSatellitePasswordToOrchestrator(orch, {
      userId,
      row,
      satelliteKey,
      dryRun: true,
    });
    plans.push({ row, userId, willCreateUser: false, xfer });
  }

  for (const plan of plans) {
    report.passwordConflicts += plan.xfer.passwordConflicts;
    report.conflicts.push(...plan.xfer.conflicts);
  }

  if (report.passwordConflicts > 0) {
    console.error(
      JSON.stringify(
        {
          ...report,
          aborted: true,
          reason: "password_conflicts — resolve before apply; no writes performed",
        },
        null,
        2,
      ),
    );
    process.exit(1);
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
            passwordHash: row.passwordHash,
          },
          select: { id: true },
        });
        userId = created.id;
        await ensureOrgMembershipForNewUser(
          userId,
          row.organizationId,
          mapSatelliteRoleToMembershipRole(row.satelliteRoleCode),
          report,
        );
        if (row.cpEmploymentId) {
          await linkEmploymentPlatformUser(row.cpEmploymentId, userId);
        }
        await transferSatellitePasswordToOrchestrator(orch, {
          userId,
          row,
          satelliteKey,
          dryRun: false,
        });
        report.createdUsers += 1;
      } else {
        report.createdUsers += 1;
        report.membershipsEnsured += 1;
        report.linked += 1;
        if (!row.controlPlaneUserId) report.writeBackSatellite += 1;
        continue;
      }
    }

    if (!userId) continue;

    report.linked += 1;
  const xfer = await transferSatellitePasswordToOrchestrator(orch, {
      userId,
      row,
      satelliteKey,
      dryRun,
    });
    report.conflicts.push(...xfer.conflicts);

    if (row.cpEmploymentId) {
      await linkEmploymentPlatformUser(row.cpEmploymentId, userId);
    }
    await upsertAliasesSafe(userId, row, report);

    if (!row.controlPlaneUserId) {
      if (!dryRun) {
        await writeBackControlPlaneUserId(row.id, userId);
      }
      report.writeBackSatellite += 1;
    }
  }

  console.log(JSON.stringify(report, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await orch.$disconnect();
    await sat.$disconnect();
  });