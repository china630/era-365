#!/usr/bin/env node
/**
 * Load auth user id map into era_orchestrator and remap workforce satellite_user_id + import labels.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { Client } = createRequire(path.join(root, "packages/satellite-kit/package.json"))("pg");

function usage() {
  console.error(`Usage:
  node scripts/unified-auth/orchestrator-workforce-remap.mjs \\
    --satellite-key industry_hotel_pms \\
    --orchestrator-database-url <url> \\
    --map-csv /path/map.csv [--dry-run]

Export the map with export-auth-user-id-map.mjs (or archive auth_user_id_map_export lines from apply) before satellite PK migrate.`);
  process.exit(2);
}

function parseArgs(argv) {
  const out = { dryRun: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--satellite-key") out.satelliteKey = argv[++i];
    else if (a === "--orchestrator-database-url") out.orchUrl = argv[++i];
    else if (a === "--map-csv") out.mapCsv = argv[++i];
    else if (a === "--dry-run") out.dryRun = true;
  }
  return out;
}

function readMapCsv(file) {
  const rows = [];
  const text = fs.readFileSync(file, "utf8");
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("old_id,")) continue;
    const [old_id, new_id] = t.split(",").map((p) => p.trim());
    if (old_id && new_id) rows.push({ old_id, new_id });
  }
  return rows;
}

async function countWouldUpdate(client, satelliteKey) {
  const a = await client.query(
    `SELECT COUNT(*)::int AS n
     FROM workforce_assignments w
     INNER JOIN _auth_user_id_map m ON w.satellite_user_id = m.old_id
     WHERE w.satellite_key = $1`,
    [satelliteKey],
  );
  const b = await client.query(
    `SELECT COUNT(*)::int AS n
     FROM workforce_role_bindings w
     INNER JOIN _auth_user_id_map m ON w.satellite_user_id = m.old_id
     WHERE w.satellite_key = $1`,
    [satelliteKey],
  );
  const l = await client.query(
    `SELECT COUNT(*)::int AS n
     FROM user_staff_satellite_imports i
     INNER JOIN _auth_user_id_map m ON i.label = 'satellite:' || $1 || ':' || m.old_id`,
    [satelliteKey],
  );
  return {
    assignments: a.rows[0].n,
    bindings: b.rows[0].n,
    labels: l.rows[0].n,
  };
}

async function applyRemap(client, satelliteKey, rows, dryRun) {
  if (rows.length === 0) {
    throw new Error("auth user id map is empty — aborting orchestrator remap");
  }
  await client.query("BEGIN");
  try {
    await client.query(`CREATE TEMP TABLE _auth_user_id_map (
      old_id text PRIMARY KEY,
      new_id uuid NOT NULL
    ) ON COMMIT DROP`);
    for (const r of rows) {
      await client.query(
        `INSERT INTO _auth_user_id_map (old_id, new_id) VALUES ($1, $2::uuid)
         ON CONFLICT (old_id) DO UPDATE SET new_id = EXCLUDED.new_id`,
        [r.old_id, r.new_id],
      );
    }
  /** @type {{ assignments: number; bindings: number; labels: number }} */
    let counts = { assignments: 0, bindings: 0, labels: 0 };
    if (dryRun) {
      counts = await countWouldUpdate(client, satelliteKey);
    } else {
      const a = await client.query(
        `UPDATE workforce_assignments w
         SET satellite_user_id = m.new_id::text
         FROM _auth_user_id_map m
         WHERE w.satellite_key = $1
           AND w.satellite_user_id IS NOT NULL
           AND w.satellite_user_id = m.old_id`,
        [satelliteKey],
      );
      counts.assignments = a.rowCount ?? 0;
      const b = await client.query(
        `UPDATE workforce_role_bindings w
         SET satellite_user_id = m.new_id::text
         FROM _auth_user_id_map m
         WHERE w.satellite_key = $1
           AND w.satellite_user_id IS NOT NULL
           AND w.satellite_user_id = m.old_id`,
        [satelliteKey],
      );
      counts.bindings = b.rowCount ?? 0;
      const l = await client.query(
        `UPDATE user_staff_satellite_imports i
         SET label = 'satellite:' || $1 || ':' || m.new_id::text
         FROM _auth_user_id_map m
         WHERE i.label = 'satellite:' || $1 || ':' || m.old_id`,
        [satelliteKey],
      );
      counts.labels = l.rowCount ?? 0;
    }
    const stillA = await client.query(
      `SELECT COUNT(*)::int AS n
       FROM workforce_assignments w
       JOIN _auth_user_id_map m ON w.satellite_user_id = m.old_id
       WHERE w.satellite_key = $1`,
      [satelliteKey],
    );
    const stillB = await client.query(
      `SELECT COUNT(*)::int AS n
       FROM workforce_role_bindings w
       JOIN _auth_user_id_map m ON w.satellite_user_id = m.old_id
       WHERE w.satellite_key = $1`,
      [satelliteKey],
    );
    if (dryRun) await client.query("ROLLBACK");
    else await client.query("COMMIT");
    return {
      mapRows: rows.length,
      ...(dryRun ? { wouldUpdate: counts } : { updated: counts }),
      stillOldAssignments: stillA.rows[0].n,
      stillOldBindings: stillB.rows[0].n,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  }
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.orchUrl || !args.satelliteKey || !args.mapCsv) usage();

  const rows = readMapCsv(args.mapCsv);

  const client = new Client({ connectionString: args.orchUrl });
  await client.connect();
  try {
    const report = await applyRemap(client, args.satelliteKey, rows, args.dryRun);
    console.log(JSON.stringify({ dryRun: args.dryRun, satelliteKey: args.satelliteKey, ...report }, null, 2));
    if (!args.dryRun && (report.stillOldAssignments > 0 || report.stillOldBindings > 0)) {
      console.error("orchestrator-workforce-remap: stale satellite_user_id rows remain");
      process.exit(1);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});