/**
 * Idempotent backfill: satellite staff password hashes + login/phone → orchestrator User + aliases.
 *
 * Production: node scripts/dist/migrate-staff-credentials-from-satellites.cjs --dry-run|--apply
 * Dev: npx tsx scripts/migrate-staff-credentials-from-satellites.ts --dry-run|--apply
 */
import "dotenv/config";
import { runStaffCredentialMigrate } from "./lib/staff-migrate-runner.ts";

const dryRun =
  process.argv.includes("--dry-run") || !process.argv.includes("--apply");
const satDb = process.env.STAFF_MIGRATE_SATELLITE_DATABASE_URL?.trim();
const satelliteKey = process.env.STAFF_MIGRATE_SATELLITE_KEY?.trim() ?? "unknown";
const orchUrl = process.env.DATABASE_URL?.trim();

if (!satDb || !orchUrl) {
  console.error("Set DATABASE_URL and STAFF_MIGRATE_SATELLITE_DATABASE_URL");
  process.exit(1);
}

async function main() {
  const report = await runStaffCredentialMigrate({
    orchUrl,
    satDb,
    satelliteKey,
    dryRun,
  });
  console.log(JSON.stringify(report, null, 2));
  if (report.aborted) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});