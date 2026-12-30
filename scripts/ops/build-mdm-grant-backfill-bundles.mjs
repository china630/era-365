#!/usr/bin/env node
/**
 * Plain-Node CJS bundles for MDM PersonAccessGrant backfill (no tsx, no satellite-kit).
 */
import { mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");
const esbuildBin = resolve(repoRoot, "era-orchestrator/node_modules/esbuild/bin/esbuild");

const targets = [
  {
    satellite: "era-hotel-pms",
    entry: "mdm-grant-backfill.hotel.bundle.ts",
    outfile: "mdm-person-access-grant-backfill.cjs",
  },
  {
    satellite: "era-clinic",
    entry: "mdm-grant-backfill.clinic.bundle.ts",
    outfile: "mdm-person-access-grant-backfill.cjs",
  },
];

mkdirSync(resolve(repoRoot, "era-hotel-pms/scripts/ops/dist"), { recursive: true });
mkdirSync(resolve(repoRoot, "era-clinic/scripts/ops/dist"), { recursive: true });

for (const t of targets) {
  const entry = resolve(here, t.entry);
  const outfile = resolve(repoRoot, t.satellite, "scripts/ops/dist", t.outfile);
  const run = spawnSync(
    esbuildBin,
    [
      entry,
      "--bundle",
      "--platform=node",
      "--target=node22",
      "--format=cjs",
      "--packages=external",
      "--external:@prisma/client",
      "--external:pg",
      `--outfile=${outfile}`,
      "--sourcemap",
    ],
    { stdio: "inherit" },
  );
  if (run.status !== 0) {
    process.exit(run.status ?? 1);
  }
  console.log(`mdm-grant-backfill OK: ${outfile}`);
}