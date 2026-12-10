import assert from "node:assert/strict";
import { randomBytes, createCipheriv } from "node:crypto";
import { after, describe, it } from "node:test";
import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(resolve(root, "era-finance-core/package.json"));
const { Client } = require("pg");
const { deriveKeyMaterial, loadKeyRing, decryptWithRing } = await import(
  "../../packages/satellite-kit/dist/security/pii-keyring.js"
);
const { finBlindLabel } = await import("../../packages/satellite-kit/dist/security/pii-labels.js");
const { reencryptTable } = await import(
  "../../packages/satellite-kit/dist/security/pii-reencrypt-table.js"
);

const url = process.env.DATABASE_URL;
const schema = "pii_rotation_itest";

function legacyV1(plain, material) {
  const key = deriveKeyMaterial(material);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), body.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}

describe("pii reencrypt integration", { skip: url ? false : "DATABASE_URL is not set" }, () => {
  const client = url ? new Client({ connectionString: url }) : null;

  after(async () => {
    if (!client) return;
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await client.end();
  });

  it("re-encrypts a legacy row once and leaves the second pass unchanged", async () => {
    await client.connect();
    await client.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await client.query(`CREATE SCHEMA ${schema}`);
    await client.query(
      `CREATE TABLE ${schema}.persons (id text primary key, fin_cipher text, fin_blind_index text)`,
    );
    const oldEnc = "test-pii-encryption-key-32chars!!";
    const oldBlind = "test-pii-blind-index-key-32chars!";
    const fin = "ABC1234";
    const enc = loadKeyRing({
      currentMaterial: "test-pii-encryption-key-rotated-32b",
      currentId: "k2026",
      previousList: `legacy:${oldEnc}`,
    });
    const blind = loadKeyRing({
      currentMaterial: "test-pii-blind-index-key-rotated!!",
      currentId: "b2",
      previousList: `legacy:${oldBlind}`,
    });
    const oldBlindRing = loadKeyRing({ currentMaterial: oldBlind });
    const { blindIndexWithRing } = await import("../../packages/satellite-kit/dist/security/pii-keyring.js");
    await client.query(`INSERT INTO ${schema}.persons (id, fin_cipher, fin_blind_index) VALUES ($1, $2, $3)`, [
      "p1",
      legacyV1(fin, oldEnc),
      blindIndexWithRing(finBlindLabel(fin), oldBlindRing),
    ]);
    const job = {
      table: "persons",
      idColumn: "id",
      ciphers: [{ column: "fin_cipher" }],
      blinds: [{ column: "fin_blind_index", fromCipher: "fin_cipher", label: (plain) => finBlindLabel(plain) }],
    };
    await client.query(`SET search_path TO ${schema}`);
    const first = await reencryptTable(client, job, enc, blind, { batchSize: 10, dryRun: false });
    assert.equal(first.reencrypted, 1);
    assert.equal(first.blindUpdated, 1);
    const stored = await client.query(`SELECT fin_cipher, fin_blind_index FROM persons WHERE id = $1`, ["p1"]);
    assert.equal(decryptWithRing(stored.rows[0].fin_cipher, enc), fin);
    assert.equal(String(stored.rows[0].fin_cipher).startsWith("v2:k2026:"), true);
    const second = await reencryptTable(client, job, enc, blind, { batchSize: 10, dryRun: false });
    assert.equal(second.reencrypted, 0);
    assert.equal(second.blindUpdated, 0);
    assert.equal(second.alreadyCurrent, 1);
  });
});
