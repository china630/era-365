#!/usr/bin/env node
/**
 * Export old satellite User PK → orchestrator UUID map before (or while) industry PK migrate.
 * Output CSV columns: old_id,new_id
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { SATELLITES } from "./migrate-config.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { Client } = createRequire(path.join(root, "packages/satellite-kit/package.json"))("pg");

function usage() {
  console.error(`Usage:
  node scripts/unified-auth/export-auth-user-id-map.mjs --satellite <slug> --database-url <url> --output <file.csv>
  node scripts/unified-auth/export-auth-user-id-map.mjs --from-psql-export <auth_export.tsv> --output <file.csv>

Satellite slugs: ${SATELLITES.map((s) => s.slug).join(", ")}`);
  process.exit(2);
}

function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--satellite") out.satellite = argv[++i];
    else if (a === "--database-url") out.databaseUrl = argv[++i];
    else if (a === "--output") out.output = argv[++i];
    else if (a === "--from-psql-export") out.psqlExport = argv[++i];
  }
  return out;
}

async function exportFromSatellite(databaseUrl, userTableSql) {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const q = await client.query(`
      SELECT u.id::text AS old_id, u.control_plane_user_id::text AS new_id
      FROM ${userTableSql} u
      WHERE u.control_plane_user_id IS NOT NULL
        AND u.id::text IS DISTINCT FROM u.control_plane_user_id::text
      ORDER BY u.id::text`);
    return q.rows;
  } finally {
    await client.end();
  }
}

function rowsFromPsqlExport(text) {
  const rows = [];
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("record_type")) continue;
    const parts = t.split("|").map((p) => p.trim());
    if (parts.length >= 3 && parts[0] === "auth_user_id_map_export") {
      rows.push({ old_id: parts[1], new_id: parts[2] });
    }
  }
  return rows;
}

function writeCsv(file, rows) {
  const body = ["old_id,new_id", ...rows.map((r) => `${r.old_id},${r.new_id}`)].join("\n") + "\n";
  fs.writeFileSync(file, body, "utf8");
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.output) usage();

  let rows = [];
  if (args.psqlExport) {
    rows = rowsFromPsqlExport(fs.readFileSync(args.psqlExport, "utf8"));
  } else if (args.satellite && args.databaseUrl) {
    const cfg = SATELLITES.find((s) => s.slug === args.satellite);
    if (!cfg) {
      console.error(`Unknown satellite slug: ${args.satellite}`);
      process.exit(1);
    }
    const userModel = cfg.userModels[0];
    const userTable = userModel === "OpsUser" ? '"OpsUser"' : '"User"';
    rows = await exportFromSatellite(args.databaseUrl, userTable);
  } else {
    usage();
  }

  if (rows.length === 0) {
    console.error("export-auth-user-id-map: no rows (migrate may already be applied — use orchestrator-workforce-remap --rebuild-from-satellite)");
    process.exit(1);
  }
  writeCsv(args.output, rows);
  console.log(`Wrote ${rows.length} map row(s) to ${args.output}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});