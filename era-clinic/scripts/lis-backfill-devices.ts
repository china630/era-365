/**
 * One-off: attach lis_device rows and re-queue UNRECOGNIZED raw results for one connector.
 * Dry-run is the default. Does not change listener ports or ACK, and does not
 * overwrite DISTRIBUTED rows or existing LabResult values.
 *
 *   npx tsx scripts/lis-backfill-devices.ts --org <organizationId> --connector <connectorId>
 *   npx tsx scripts/lis-backfill-devices.ts --org <organizationId> --connector <connectorId> --apply
 */
import { backfillConnectorDevices } from "../src/domain/lis/lis-device-backfill.service";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const organizationId = arg("--org");
  const connectorId = arg("--connector");
  if (!organizationId || !connectorId) {
    console.error("Required: --org <organizationId> --connector <connectorId> [--apply]");
    process.exit(2);
  }
  const dryRun = !process.argv.includes("--apply");
  const report = await backfillConnectorDevices({
    organizationId,
    connectorId,
    actorUserId: null,
    dryRun,
  });
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : "backfill failed");
  process.exit(1);
});
