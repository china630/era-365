/**
 * Clinic SQL history starts with ALTER TABLE "PatientRef", so `migrate deploy`
 * cannot bootstrap an empty database. Same path as the satellite image:
 * apply a baseline generated from the current schema, stamp every migration
 * folder, then `prisma migrate deploy` (no pending SQL on a fresh baseline).
 */
const { createHash, randomUUID } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { readdirSync, readFileSync, writeFileSync, existsSync, unlinkSync } = require("node:fs");
const path = require("node:path");

const root = __dirname;
const migrationsDir = path.join(root, "prisma", "migrations");

function psqlUrl() {
  return String(process.env.DATABASE_URL || "").replace(/\?.*$/, "");
}

function psql(sql) {
  return execFileSync("psql", [psqlUrl(), "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", sql], {
    encoding: "utf8",
  }).trim();
}

function tableCount() {
  const out = psql(
    `SELECT count(*) FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
       AND table_name <> '_prisma_migrations'`,
  );
  return Number.parseInt(out, 10) || 0;
}

function ensureMigrationsTable() {
  psql(`
    CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
      "id" VARCHAR(36) PRIMARY KEY,
      "checksum" VARCHAR(64) NOT NULL,
      "finished_at" TIMESTAMPTZ,
      "migration_name" VARCHAR(255) NOT NULL,
      "logs" TEXT,
      "rolled_back_at" TIMESTAMPTZ,
      "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
      "applied_steps_count" INTEGER NOT NULL DEFAULT 0
    )
  `);
}

function stampAll() {
  const dirs = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  const statements = [];
  for (const name of dirs) {
    const sqlPath = path.join(migrationsDir, name, "migration.sql");
    if (!existsSync(sqlPath)) continue;
    const sum = createHash("sha256").update(readFileSync(sqlPath)).digest("hex");
    const safe = name.replace(/'/g, "''");
    statements.push(
      `INSERT INTO "_prisma_migrations" (id, checksum, finished_at, migration_name, logs, applied_steps_count)
       SELECT '${randomUUID()}', '${sum}', NOW(), '${safe}', NULL, 1
       WHERE NOT EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE migration_name = '${safe}' AND finished_at IS NOT NULL);`,
    );
  }
  execFileSync("psql", [psqlUrl(), "-v", "ON_ERROR_STOP=1"], {
    input: statements.join("\n"),
    encoding: "utf8",
  });
}

function applyBaseline() {
  const file = path.join(root, "tmp-integration-baseline.sql");
  const sql = execFileSync(
    "npx",
    ["prisma", "migrate", "diff", "--from-empty", "--to-schema-datamodel", "prisma/schema.prisma", "--script"],
    { cwd: root, encoding: "utf8", env: process.env },
  );
  writeFileSync(file, sql);
  try {
    execFileSync("npx", ["prisma", "db", "execute", "--schema", "prisma/schema.prisma", "--file", file], {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    });
  } finally {
    if (existsSync(file)) unlinkSync(file);
  }
}

module.exports = async function globalSetup() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for era-clinic integration tests");
  }
  if (tableCount() === 0) {
    const migrationsTable = psql(`SELECT to_regclass('public._prisma_migrations')`);
    if (migrationsTable) psql(`DELETE FROM "_prisma_migrations"`);
    applyBaseline();
    ensureMigrationsTable();
    stampAll();
  }
  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  });
};
