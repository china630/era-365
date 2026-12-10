import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { seedManagedSecrets } from "../lib/managed-secrets-seed.mjs";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const require = createRequire(path.join(root, "packages/satellite-kit/package.json"));

test("seed is idempotent, dry-run prints no values, and strict keys are not replaced", async (t) => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    t.skip("DATABASE_URL is not set");
    return;
  }
  const pg = require("pg");
  const envelope = await import(
    pathToFileURL(path.join(root, "packages/satellite-kit/dist/secrets/envelope.js")).href
  );
  const master = randomBytes(32).toString("hex");
  const key = envelope.masterKeyBytes(master);
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  const client = await pool.connect();
  const schema = `seed_${randomBytes(4).toString("hex")}`;
  const pii = `pii-${randomBytes(8).toString("hex")}`;
  const token = `tok-${randomBytes(8).toString("hex")}`;
  const values = {
    ORCHESTRATOR_INTERNAL_SERVICE_TOKEN: token,
    MDM_INTERNAL_SERVICE_TOKEN: "",
    SATELLITE_BRIDGE_SECRET: "",
    PII_ENCRYPTION_KEY: pii,
    PII_BLIND_INDEX_KEY: "",
    AUDIT_HASH_SECRET: "",
    PAYROLL_EXPORT_SIGN_SECRET: "",
    BANK_DBO_OTP_PEPPER: "",
    FINANCE_INTERNAL_SERVICE_TOKEN: "",
  };
  try {
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(`SET search_path TO ${schema}`);
    const query = (sql, params) => client.query(sql, params);
    const first = await seedManagedSecrets({
      dryRun: false,
      values,
      encrypt: (plain, name) => envelope.encryptManagedSecret(plain, name, key),
      decrypt: (payload, name) => envelope.decryptManagedSecret(payload, name, key),
      query,
    });
    assert.equal(first.find((row) => row.name === "PII_ENCRYPTION_KEY")?.status, "inserted");
    assert.equal(first.find((row) => row.name === "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN")?.status, "inserted");
    assert.equal(first.find((row) => row.name === "AUDIT_HASH_SECRET")?.status, "missing");
    const again = await seedManagedSecrets({
      dryRun: false,
      values,
      encrypt: (plain, name) => envelope.encryptManagedSecret(plain, name, key),
      decrypt: (payload, name) => envelope.decryptManagedSecret(payload, name, key),
      query,
    });
    assert.equal(again.find((row) => row.name === "PII_ENCRYPTION_KEY")?.status, "unchanged");
    const drifted = await seedManagedSecrets({
      dryRun: true,
      values: { ...values, PII_ENCRYPTION_KEY: `other-${randomBytes(4).toString("hex")}` },
      encrypt: (plain, name) => envelope.encryptManagedSecret(plain, name, key),
      decrypt: (payload, name) => envelope.decryptManagedSecret(payload, name, key),
      query,
    });
    assert.equal(drifted.find((row) => row.name === "PII_ENCRYPTION_KEY")?.status, "differs");
    const stored = await client.query("SELECT ciphertext FROM era_managed_secrets WHERE name = $1", [
      "PII_ENCRYPTION_KEY",
    ]);
    assert.equal(envelope.decryptManagedSecret(stored.rows[0].ciphertext, "PII_ENCRYPTION_KEY", key), pii);
    const stdout = JSON.stringify(first) + JSON.stringify(again) + JSON.stringify(drifted);
    assert.equal(stdout.includes(pii), false);
    assert.equal(stdout.includes(token), false);
  } finally {
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    client.release();
    await pool.end();
  }

  const cli = spawnSync(
    process.execPath,
    [path.join(root, "scripts/seed-managed-secrets.mjs"), "--dry-run", "--from-env"],
    {
      cwd: root,
      env: {
        ...process.env,
        ERA_SECRETS_MASTER_KEY: master,
        PII_ENCRYPTION_KEY: pii,
        ORCHESTRATOR_INTERNAL_SERVICE_TOKEN: token,
        DATABASE_URL: databaseUrl,
      },
      encoding: "utf8",
    },
  );
  const combined = `${cli.stdout ?? ""}\n${cli.stderr ?? ""}`;
  assert.equal(combined.includes(pii), false, "seed cli printed a secret value");
  assert.equal(combined.includes(token), false, "seed cli printed a token");
  assert.match(cli.stdout ?? "", /PII_ENCRYPTION_KEY /);
});
