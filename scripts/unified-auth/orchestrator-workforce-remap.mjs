#!/usr/bin/env node
/**
 * Load auth user id map into era_orchestrator and remap workforce satellite_user_id + import labels.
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
  node scripts/unified-auth/orchestrator-workforce-remap.mjs \\
    --satellite-key industry_hotel_pms \\
    --orchestrator-database-url <url> \\
    --map-csv /path/map.csv [--dry-run]

  # After satellite PK migrate when CSV was not saved:
  node scripts/unified-auth/orchestrator-workforce-remap.mjs \\
    --satellite-key industry_hotel_pms \\
    --orchestrator-database-url <url> \\
    --satellite-database-url <url> \\
    --rebuild-from-satellite [--dry-run]`);
  process.exit(2);
}

function parseArgs(argv) {
  const out = { dryRun: false, rebuild: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--satellite-key") out.satelliteKey = argv[++i];
    else if (a === "--orchestrator-database-url") out.orchUrl = argv[++i];
    else if (a === "--satellite-database-url") out.satUrl = argv[++i];
    else if (a === "--map-csv") out.mapCsv = argv[++i];
    else if (a === "--dry-run") out.dryRun = true;
    else if (a === "--rebuild-from-satellite") out.rebuild = true;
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

/** Join orch stale workforce satellite_user_id with satellite User.id via cp_employment_id. */
async function rebuildMapFromDatabases(orchUrl, satUrl, satelliteKey, userTable) {
  const orch = new Client({ connectionString: orchUrl });
  const sat = new Client({ connectionString: satUrl });
  await orch.connect();
  await sat.connect();
  try {
    const wf = await orch.query(
      `SELECT DISTINCT w.satellite_user_id AS old_id, w.cp_employment_id::text AS cp
       FROM workforce_assignments w
       WHERE w.satellite_key = $1
         AND w.satellite_user_id IS NOT NULL
         AND w.cp_employment_id IS NOT NULL
       UNION
       SELECT DISTINCT w.satellite_user_id AS old_id, NULL::text AS cp
       FROM workforce_role_bindings w
       WHERE w.satellite_key = $1
         AND w.satellite_user_id IS NOT NULL`,
      [satelliteKey],
    );
    const map = new Map();
    for (const row of wf.rows) {
      const oldId = row.old_id?.trim();
      if (!oldId || map.has(oldId)) continue;
      let newId = null;
      if (row.cp) {
        const u = await sat.query(
          `SELECT id::text AS id FROM ${userTable} WHERE cp_employment_id = $1::uuid LIMIT 2`,
          [row.cp],
        );
        if (u.rowCount === 1) newId = u.rows[0].id;
      }
      if (!newId) {
        const u = await sat.query(
          `SELECT id::text AS id FROM ${userTable} WHERE id::text = $1 OR control_plane_user_id::text = $1 LIMIT 1`,
          [oldId],
        );
        if (u.rowCount === 1 && u.rows[0].id !== oldId) newId = u.rows[0].id;
      }
      if (newId && newId !== oldId) map.set(oldId, newId);
    }
    return [...map.entries()].map(([old_id, new_id]) => ({ old_id, new_id }));
  } finally {
    await orch.end();
    await sat.end();
  }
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
    const counts = { assignments: 0, bindings: 0, labels: 0 };
    if (!dryRun) {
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
      updated: counts,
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
  if (!args.orchUrl || !args.satelliteKey) usage();
  const cfg = SATELLITES.find((s) => s.orchestratorSatelliteKey === args.satelliteKey);
  const userTable = cfg?.userModels?.[0] === "OpsUser" ? '"OpsUser"' : '"User"';

  let rows = [];
  if (args.mapCsv) {
    rows = readMapCsv(args.mapCsv);
  } else if (args.rebuild && args.satUrl) {
    rows = await rebuildMapFromDatabases(args.orchUrl, args.satUrl, args.satelliteKey, userTable);
  } else {
    usage();
  }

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