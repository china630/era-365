/**
 * Isolated Postgres for fiscal queue per-org discovery (kit integration).
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, unlinkSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

function psqlUrl() {
  return String(process.env.SATELLITE_KIT_FISCAL_QUEUE_INTEGRATION_DATABASE_URL || "").replace(
    /\?.*$/,
    "",
  );
}

function psql(sql) {
  return execFileSync("psql", [psqlUrl(), "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", sql], {
    encoding: "utf8",
  }).trim();
}

export default async function globalSetup() {
  const url = process.env.SATELLITE_KIT_FISCAL_QUEUE_INTEGRATION_DATABASE_URL?.trim();
  if (!url) return;
  const baseline = path.join(root, "tmp-baseline.sql");
  const sql = execFileSync(
    "npx",
    ["prisma", "migrate", "diff", "--from-empty", "--to-schema-datamodel", "schema.prisma", "--script"],
    { cwd: root, encoding: "utf8", env: { ...process.env, DATABASE_URL: url } },
  );
  writeFileSync(baseline, sql);
  try {
    execFileSync(
      "npx",
      ["prisma", "db", "execute", "--schema", "schema.prisma", "--file", baseline],
      { cwd: root, stdio: "inherit", env: { ...process.env, DATABASE_URL: url } },
    );
  } finally {
    if (existsSync(baseline)) unlinkSync(baseline);
  }
  execFileSync("npx", ["prisma", "generate", "--schema", "schema.prisma"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
}