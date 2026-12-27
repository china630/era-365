/**
 * Idempotent backfill: satellite User/OpsUser password hashes + login/phone → orchestrator User + aliases.
 *
 * Usage (control-plane DB + one satellite DB URLs):
 *   npx tsx scripts/migrate-staff-credentials-from-satellites.ts --dry-run
 *   npx tsx scripts/migrate-staff-credentials-from-satellites.ts --apply
 *
 * Env:
 *   DATABASE_URL — orchestrator / control plane
 *   STAFF_MIGRATE_SATELLITE_DATABASE_URL — satellite ops DB (e.g. clinic, hotel)
 *   STAFF_MIGRATE_SATELLITE_KEY — INDUSTRY_SATELLITE_KEYS value (audit log only)
 */
import { PrismaClient, StaffLoginAliasKind } from "@era365/database";
import {
  buildStaffSyntheticEmail,
  normalizeStaffLoginAliasValue,
} from "../apps/api/src/auth/staff-identifier.util";

type SatelliteStaffRow = {
  id: string;
  organizationId: string;
  login: string;
  email: string | null;
  phone: string | null;
  passwordHash: string;
  status: string;
  controlPlaneUserId: string | null;
};

const dryRun = process.argv.includes("--dry-run") || !process.argv.includes("--apply");
const satDb = process.env.STAFF_MIGRATE_SATELLITE_DATABASE_URL?.trim();
const satelliteKey = process.env.STAFF_MIGRATE_SATELLITE_KEY?.trim() ?? "unknown";

if (!satDb) {
  console.error("Set STAFF_MIGRATE_SATELLITE_DATABASE_URL");
  process.exit(1);
}

const orch = new PrismaClient();
const sat = new PrismaClient({ datasourceUrl: satDb });

async function loadSatelliteUsers(): Promise<SatelliteStaffRow[]> {
  const rows = await sat.$queryRawUnsafe<SatelliteStaffRow[]>(`
    SELECT
      id::text,
      organization_id::text AS "organizationId",
      login,
      email,
      phone,
      password_hash AS "passwordHash",
      status::text AS status,
      control_plane_user_id::text AS "controlPlaneUserId"
    FROM users
    WHERE status = 'ACTIVE'
      AND password_hash IS NOT NULL
      AND password_hash <> 'sso:no-password'
  `);
  return rows;
}

async function resolveOrchUserId(row: SatelliteStaffRow): Promise<string | null> {
  if (row.controlPlaneUserId) return row.controlPlaneUserId;
  const assignment = await orch.workforceAssignment.findFirst({
    where: {
      organizationId: row.organizationId,
      satelliteUserId: row.id,
      status: "ACTIVE",
    },
    select: { cpEmploymentId: true },
  });
  if (!assignment?.cpEmploymentId) return null;
  const employment = await orch.workforceEmployment.findUnique({
    where: { id: assignment.cpEmploymentId },
    select: { platformUserId: true },
  });
  return employment?.platformUserId ?? null;
}

async function main() {
  const rows = await loadSatelliteUsers();
  const report = {
    satelliteKey,
    dryRun,
    scanned: rows.length,
    linked: 0,
    createdUsers: 0,
    updatedPassword: 0,
    aliases: 0,
    skippedInactive: 0,
    skippedNoLink: 0,
    conflicts: [] as string[],
  };

  for (const row of rows) {
    if (row.status !== "ACTIVE") {
      report.skippedInactive += 1;
      continue;
    }
    let userId = await resolveOrchUserId(row);
    const emailRaw = row.email?.trim().toLowerCase() ?? "";
    const email =
      emailRaw && emailRaw.includes("@")
        ? emailRaw
        : buildStaffSyntheticEmail({
            login: row.login,
            organizationId: row.organizationId,
          });

    if (!userId) {
      const byEmail = await orch.user.findUnique({ where: { email }, select: { id: true } });
      if (byEmail) {
        userId = byEmail.id;
      } else if (!dryRun) {
        const created = await orch.user.create({
          data: {
            email,
            passwordHash: row.passwordHash,
          },
          select: { id: true },
        });
        userId = created.id;
        report.createdUsers += 1;
      } else {
        report.createdUsers += 1;
        userId = "dry-run-new-user";
      }
    }

    if (userId === "dry-run-new-user") {
      report.linked += 1;
      continue;
    }

    report.linked += 1;
    const existing = await orch.user.findUnique({
      where: { id: userId },
      select: { passwordHash: true, email: true },
    });
    if (!existing) {
      report.skippedNoLink += 1;
      continue;
    }

    if (existing.passwordHash !== row.passwordHash && !dryRun) {
      await orch.user.update({
        where: { id: userId },
        data: { passwordHash: row.passwordHash },
      });
      report.updatedPassword += 1;
    } else if (existing.passwordHash !== row.passwordHash) {
      report.updatedPassword += 1;
    }

    const aliasSpecs = [
      { kind: StaffLoginAliasKind.LOGIN, value: row.login },
      ...(row.phone?.trim() ? [{ kind: StaffLoginAliasKind.PHONE, value: row.phone }] : []),
    ] as const;

    for (const spec of aliasSpecs) {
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
      if (!dryRun) {
        await orch.userStaffLoginAlias.upsert({
          where: {
            organizationId_kind_normalizedValue: {
              organizationId: row.organizationId,
              kind: spec.kind,
              normalizedValue,
            },
          },
          create: {
            userId,
            organizationId: row.organizationId,
            kind: spec.kind,
            normalizedValue,
          },
          update: { userId },
        });
      }
      report.aliases += 1;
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