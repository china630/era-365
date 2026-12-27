/**
 * Deploy entry: preflight all industry satellites (cross-satellite new-staff alias check,
 * per-satellite dry-run), then apply. Uses DATABASE_URL + STAFF_MIGRATE_SATELLITE_DATABASE_URL_* env.
 *
 * Production: node scripts/dist/migrate-staff-credentials-all.cjs
 */
import "dotenv/config";
import {
  collectNewStaffAliasClaimsForSatellite,
  runStaffCredentialMigrate,
} from "./lib/staff-migrate-runner.ts";

const SATELLITE_ENV_SPECS: Array<{ key: string; urlEnv: string }> = [
  {
    key: "industry_hotel_pms",
    urlEnv: "STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_HOTEL_PMS",
  },
  {
    key: "industry_fnb_pos",
    urlEnv: "STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_FNB_POS",
  },
  {
    key: "industry_clinic",
    urlEnv: "STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_CLINIC",
  },
  {
    key: "industry_retail",
    urlEnv: "STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_RETAIL",
  },
  {
    key: "industry_logistics",
    urlEnv: "STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_LOGISTICS",
  },
  {
    key: "industry_construction",
    urlEnv: "STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_CONSTRUCTION",
  },
  {
    key: "industry_crm",
    urlEnv: "STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_CRM",
  },
  {
    key: "industry_auto_service",
    urlEnv: "STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_AUTO_SERVICE",
  },
  {
    key: "industry_wholesale",
    urlEnv: "STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_WHOLESALE",
  },
  {
    key: "industry_banking",
    urlEnv: "STAFF_MIGRATE_SATELLITE_DATABASE_URL_INDUSTRY_BANKING",
  },
];

function orchUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("DATABASE_URL is required");
    process.exit(1);
  }
  return url;
}

function resolveSatUrl(urlEnv: string): string {
  const url = process.env[urlEnv]?.trim();
  if (!url) {
    console.error(`Missing ${urlEnv} for staff credential cutover`);
    process.exit(1);
  }
  return url;
}

async function preflightCrossSatelliteNewStaffAliases(): Promise<void> {
  const orch = orchUrl();
  const seen = new Map<
    string,
    { satelliteKey: string; satelliteUserId: string }
  >();
  const conflicts: string[] = [];

  for (const spec of SATELLITE_ENV_SPECS) {
    const claims = await collectNewStaffAliasClaimsForSatellite({
      orchUrl: orch,
      satDb: resolveSatUrl(spec.urlEnv),
      satelliteKey: spec.key,
    });
    for (const claim of claims) {
      const aliasKey = `${claim.organizationId}|${claim.kind}|${claim.normalizedValue}`;
      const prior = seen.get(aliasKey);
      if (prior) {
        conflicts.push(
          `cross-satellite alias clash ${aliasKey}: ${prior.satelliteKey}/${prior.satelliteUserId} vs ${claim.satelliteKey}/${claim.satelliteUserId}`,
        );
        continue;
      }
      seen.set(aliasKey, {
        satelliteKey: claim.satelliteKey,
        satelliteUserId: claim.satelliteUserId,
      });
    }
  }

  if (conflicts.length > 0) {
    console.error(
      JSON.stringify(
        { aborted: true, reason: "cross_satellite_alias_conflicts", conflicts },
        null,
        2,
      ),
    );
    process.exit(1);
  }
}

async function main() {
  const orch = orchUrl();

  console.error("==> migrate-staff-credentials-all: cross-satellite alias preflight");
  await preflightCrossSatelliteNewStaffAliases();

  console.error("==> migrate-staff-credentials-all: per-satellite dry-run");
  for (const spec of SATELLITE_ENV_SPECS) {
    const report = await runStaffCredentialMigrate({
      orchUrl: orch,
      satDb: resolveSatUrl(spec.urlEnv),
      satelliteKey: spec.key,
      dryRun: true,
    });
    console.log(JSON.stringify({ phase: "dry-run", ...report }, null, 2));
    if (report.aborted) process.exit(1);
  }

  console.error("==> migrate-staff-credentials-all: apply");
  for (const spec of SATELLITE_ENV_SPECS) {
    const report = await runStaffCredentialMigrate({
      orchUrl: orch,
      satDb: resolveSatUrl(spec.urlEnv),
      satelliteKey: spec.key,
      dryRun: false,
    });
    console.log(JSON.stringify({ phase: "apply", ...report }, null, 2));
    if (report.aborted) process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});