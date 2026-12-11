#!/usr/bin/env node
/**
 * Copy the live managed secrets into orchestrator Postgres.
 *
 *   node scripts/seed-managed-secrets.mjs --dry-run
 *   node scripts/seed-managed-secrets.mjs --from-env
 *
 * Docker mode (prod host): reads printenv inside the running containers.
 * --from-env: reads the same names from this process. Values are never printed.
 *
 * Requires packages/satellite-kit/dist (npm run build --prefix packages/satellite-kit)
 * and ERA_SECRETS_MASTER_KEY or ERA_SECRETS_MASTER_KEY_FILE.
 * Database: DATABASE_URL, or printenv DATABASE_URL from era-orchestrator.
 */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { createRequire } from "node:module";
import {
  CONTAINER_BY_SECRET,
  MANAGED_SECRET_NAMES,
  generateManagedSecret,
  reportLine,
  resolveSecretSource,
  seedManagedSecrets,
} from "./lib/managed-secrets-seed.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const dryRun = process.argv.includes("--dry-run");
const fromEnv = process.argv.includes("--from-env");

const require = createRequire(path.join(root, "packages/satellite-kit/package.json"));

function fail(message) {
  console.error(message);
  process.exit(1);
}

const envelopeUrl = pathToFileURL(
  path.join(root, "packages/satellite-kit/dist/secrets/envelope.js"),
).href;

let envelope;
try {
  envelope = await import(envelopeUrl);
} catch {
  fail("managed-secrets: build @era/satellite-kit first (dist/secrets/envelope.js missing)");
}

let key;
try {
  key = envelope.loadMasterKey(process.env);
} catch {
  fail("managed-secrets: ERA_SECRETS_MASTER_KEY is missing or too short");
}

function printenv(container, name) {
  try {
    return execFileSync("docker", ["exec", container, "printenv", name], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).replace(/\n$/, "");
  } catch {
    return "";
  }
}

function readName(name) {
  if (fromEnv) return process.env[name]?.trim() ?? "";
  return "";
}

function readValues() {
  /** @type {Record<string, string>} */
  const values = {};
  /** @type {Record<string, string>} */
  const sources = {};
  for (const name of MANAGED_SECRET_NAMES) {
    const containerValues = fromEnv
      ? [readName(name)]
      : (CONTAINER_BY_SECRET[name] ?? []).map((container) => printenv(container, name));
    let derivedValue = "";
    if (name === "HOTEL_SECRET_BOX_KEY") {
      derivedValue = fromEnv ? readName("AUTH_JWT_SECRET") : printenv("era-hotel-pms", "AUTH_JWT_SECRET");
    } else if (name === "ERA_GUEST_QR_SECRET") {
      derivedValue = fromEnv
        ? readName("ERA_GUEST_IDENTITY_SECRET")
        : printenv("era-orchestrator", "ERA_GUEST_IDENTITY_SECRET");
    }
    const resolved = resolveSecretSource(name, {
      containerValues,
      derivedValue,
      generate: generateManagedSecret,
    });
    if (resolved.mismatch) {
      console.log(`${name} container mismatch`);
      values.__mismatch = "1";
    }
    values[name] = resolved.value;
    sources[name] = resolved.source;
  }
  return { values, sources };
}

function databaseUrl() {
  if (process.env.DATABASE_URL?.trim()) return process.env.DATABASE_URL.trim();
  if (fromEnv) return "";
  const fromContainer = printenv("era-orchestrator", "DATABASE_URL");
  return fromContainer.trim();
}

const { values, sources } = readValues();
if (values.__mismatch) {
  fail("managed-secrets: container values differ; nothing written");
}
delete values.__mismatch;

const connectionString = databaseUrl();
if (!connectionString) {
  fail("managed-secrets: DATABASE_URL is missing");
}

const pg = require("pg");
const pool = new pg.Pool({ connectionString, max: 1 });

try {
  const report = await seedManagedSecrets({
    dryRun,
    values,
    sources,
    encrypt: (plain, name) => envelope.encryptManagedSecret(plain, name, key),
    decrypt: (payload, name) => envelope.decryptManagedSecret(payload, name, key),
    query: (sql, params) => pool.query(sql, params),
  });
  for (const row of report) console.log(reportLine(row));
  const bad = report.filter((row) => row.status === "missing" || row.status === "differs" || row.status === "undecryptable");
  if (bad.length) process.exitCode = 1;
} catch {
  fail("managed-secrets: database write failed");
} finally {
  await pool.end();
}
