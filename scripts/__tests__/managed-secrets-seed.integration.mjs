import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import {
  generateManagedSecret,
  MANAGED_SECRET_NAMES,
  reportLine,
  resolveSecretSource,
  SECRET_SOURCE_POLICY,
  seedManagedSecrets,
} from "../lib/managed-secrets-seed.mjs";

test("every catalog key has one source policy", () => {
  assert.equal(Object.keys(SECRET_SOURCE_POLICY).length, MANAGED_SECRET_NAMES.length);
  for (const name of MANAGED_SECRET_NAMES) {
    assert.ok(SECRET_SOURCE_POLICY[name], name);
  }
});

test("hotel secret box is derived from AUTH_JWT_SECRET and the report has no value", () => {
  const auth = generateManagedSecret();
  const resolved = resolveSecretSource("HOTEL_SECRET_BOX_KEY", {
    containerValues: [""],
    derivedValue: auth,
    generate: () => {
      throw new Error("must not generate");
    },
  });
  assert.equal(resolved.source, "derived");
  assert.equal(resolved.value, auth);
  assert.equal(resolved.mismatch, false);
  const line = reportLine({ name: "HOTEL_SECRET_BOX_KEY", source: resolved.source, status: "would-insert" });
  assert.equal(line.includes(auth), false);
  assert.equal(line, "HOTEL_SECRET_BOX_KEY derived would-insert");
});

test("dedicated hotel box wins over the auth fallback", () => {
  const dedicated = generateManagedSecret();
  const auth = generateManagedSecret();
  const resolved = resolveSecretSource("HOTEL_SECRET_BOX_KEY", {
    containerValues: ["", dedicated],
    derivedValue: auth,
    generate: generateManagedSecret,
  });
  assert.equal(resolved.source, "container");
  assert.equal(resolved.value, dedicated);
});

test("payroll, finance token, guest qr, and OTP pepper generate when no container value exists", () => {
  for (const name of [
    "PAYROLL_EXPORT_SIGN_SECRET",
    "FINANCE_INTERNAL_SERVICE_TOKEN",
    "ERA_GUEST_QR_SECRET",
    "BANK_DBO_OTP_PEPPER",
  ]) {
    const resolved = resolveSecretSource(name, {
      containerValues: ["", ""],
      derivedValue: "",
      generate: generateManagedSecret,
    });
    assert.equal(resolved.source, "generated", name);
    assert.ok(resolved.value.length >= 40, name);
    const line = reportLine({ name, source: resolved.source, status: "would-insert" });
    assert.equal(line.includes(resolved.value), false, name);
    assert.equal(line, `${name} generated would-insert`);
  }
});

test("guest qr uses the identity alias before generating", () => {
  const alias = generateManagedSecret();
  const resolved = resolveSecretSource("ERA_GUEST_QR_SECRET", {
    containerValues: [""],
    derivedValue: alias,
    generate: () => {
      throw new Error("must not generate");
    },
  });
  assert.equal(resolved.source, "derived");
  assert.equal(resolved.value, alias);
});

test("a container OTP pepper wins and is not replaced", () => {
  const pepper = generateManagedSecret();
  const resolved = resolveSecretSource("BANK_DBO_OTP_PEPPER", {
    containerValues: [pepper],
    generate: () => {
      throw new Error("must not generate");
    },
  });
  assert.equal(resolved.source, "container");
  assert.equal(resolved.value, pepper);
});

test("strict keys are never generated", () => {
  for (const name of ["PII_ENCRYPTION_KEY", "PII_BLIND_INDEX_KEY", "AUDIT_HASH_SECRET"]) {
    const resolved = resolveSecretSource(name, {
      containerValues: [""],
      generate: () => {
        throw new Error("must not generate");
      },
    });
    assert.equal(resolved.source, "missing", name);
    assert.equal(resolved.value, "", name);
    assert.equal(SECRET_SOURCE_POLICY[name], "container", name);
  }
});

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
