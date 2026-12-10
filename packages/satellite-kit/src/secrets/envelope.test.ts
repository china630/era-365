import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  decryptManagedSecret,
  encryptManagedSecret,
  loadMasterKey,
  masterKeyBytes,
} from "./envelope";

describe("managed secret envelope", () => {
  it("round-trips AES-256-GCM and rejects a tampered tag", () => {
    const key = randomBytes(32);
    const name = "SATELLITE_BRIDGE_SECRET";
    const plain = `value-${randomBytes(8).toString("hex")}`;
    const payload = encryptManagedSecret(plain, name, key);
    assert.equal(decryptManagedSecret(payload, name, key), plain);
    const parts = payload.split(".");
    parts[3] = Buffer.from("tampered-tag!!!!").toString("base64url");
    assert.throws(
      () => decryptManagedSecret(parts.join("."), name, key),
      /cannot decrypt SATELLITE_BRIDGE_SECRET/,
    );
  });

  it("binds the secret name as AAD", () => {
    const key = randomBytes(32);
    const payload = encryptManagedSecret("same", "PII_ENCRYPTION_KEY", key);
    assert.throws(
      () => decryptManagedSecret(payload, "PII_BLIND_INDEX_KEY", key),
      /cannot decrypt PII_BLIND_INDEX_KEY/,
    );
  });

  it("derives the same AES key from hex and rejects a short master key", () => {
    const hex = randomBytes(32).toString("hex");
    const a = masterKeyBytes(hex);
    const b = masterKeyBytes(hex.toUpperCase());
    assert.equal(a.equals(b), true);
    assert.equal(a.length, 32);
    assert.throws(() => masterKeyBytes("short"), /too short/);
  });

  it("reads the master key from a file when the env value is absent", () => {
    const dir = mkdtempSync(join(tmpdir(), "era-master-"));
    const file = join(dir, "master");
    const hex = randomBytes(32).toString("hex");
    writeFileSync(file, `${hex}\n`, { mode: 0o600 });
    const key = loadMasterKey({ ERA_SECRETS_MASTER_KEY_FILE: file } as NodeJS.ProcessEnv);
    assert.equal(key.equals(masterKeyBytes(hex)), true);
  });
});
