import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, describe, it } from "node:test";
import { MANAGED_SECRET_NAMES, ROTATION_WINDOW_MS } from "./catalog";
import { encryptManagedSecret, masterKeyBytes } from "./envelope";
import {
  cachedSecret,
  getSecret,
  replaceManagedSecretsSnapshot,
  resetManagedSecretsForTests,
  secretMatches,
  secretSource,
} from "./read";
import {
  listManagedSecretStatus,
  rotateManagedSecret,
  SecretRotationLockedError,
  setSecretStoreForTests,
  type SecretRow,
  type SecretStore,
} from "./store";

const MASTER = randomBytes(32).toString("hex");

function memoryStore(rows: SecretRow[] = []): SecretStore & { rows: SecretRow[] } {
  const state = { rows: [...rows] };
  return {
    rows: state.rows,
    async list() {
      return state.rows.map((row) => ({ ...row }));
    },
    async upsert(row: SecretRow) {
      const idx = state.rows.findIndex((item) => item.name === row.name);
      if (idx >= 0) state.rows[idx] = row;
      else state.rows.push(row);
    },
  };
}

describe("getSecret", () => {
  const prevNode = process.env.NODE_ENV;
  const prevMaster = process.env.ERA_SECRETS_MASTER_KEY;
  const prevToken = process.env.FINANCE_INTERNAL_SERVICE_TOKEN;

  afterEach(() => {
    if (prevNode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNode;
    if (prevMaster === undefined) delete process.env.ERA_SECRETS_MASTER_KEY;
    else process.env.ERA_SECRETS_MASTER_KEY = prevMaster;
    if (prevToken === undefined) delete process.env.FINANCE_INTERNAL_SERVICE_TOKEN;
    else process.env.FINANCE_INTERNAL_SERVICE_TOKEN = prevToken;
    setSecretStoreForTests(null);
    resetManagedSecretsForTests();
  });

  it("prefers the encrypted database row over env", async () => {
    process.env.ERA_SECRETS_MASTER_KEY = MASTER;
    const key = masterKeyBytes(MASTER);
    const fromDb = `db-${randomBytes(4).toString("hex")}`;
    process.env.FINANCE_INTERNAL_SERVICE_TOKEN = `env-${randomBytes(4).toString("hex")}`;
    const store = memoryStore([
      {
        name: "FINANCE_INTERNAL_SERVICE_TOKEN",
        ciphertext: encryptManagedSecret(fromDb, "FINANCE_INTERNAL_SERVICE_TOKEN", key),
        previousCiphertext: null,
        previousValidUntil: null,
        rotatedAt: new Date("2026-12-10T00:00:00.000Z"),
      },
    ]);
    setSecretStoreForTests(store);
    const { refreshManagedSecrets } = await import("./store");
    await refreshManagedSecrets();
    assert.equal(getSecret("FINANCE_INTERNAL_SERVICE_TOKEN"), fromDb);
    assert.equal(secretSource("FINANCE_INTERNAL_SERVICE_TOKEN"), "db");
  });

  it("uses env when the database has no row", () => {
    const fromEnv = `env-${randomBytes(4).toString("hex")}`;
    process.env.FINANCE_INTERNAL_SERVICE_TOKEN = fromEnv;
    assert.equal(getSecret("FINANCE_INTERNAL_SERVICE_TOKEN"), fromEnv);
    assert.equal(secretSource("FINANCE_INTERNAL_SERVICE_TOKEN"), "env");
  });

  it("fails closed in production when both are missing", () => {
    process.env.NODE_ENV = "production";
    delete process.env.FINANCE_INTERNAL_SERVICE_TOKEN;
    assert.throws(
      () => getSecret("FINANCE_INTERNAL_SERVICE_TOKEN"),
      /FINANCE_INTERNAL_SERVICE_TOKEN is required in production/,
    );
  });

  it("uses ConfigService when the database and process env have no value", () => {
    delete process.env.FINANCE_INTERNAL_SERVICE_TOKEN;
    const fromConfig = `cfg-${randomBytes(4).toString("hex")}`;
    const config = { get: (name: string) => (name === "FINANCE_INTERNAL_SERVICE_TOKEN" ? fromConfig : undefined) };
    assert.equal(getSecret("FINANCE_INTERNAL_SERVICE_TOKEN", process.env, config), fromConfig);
    assert.equal(secretSource("FINANCE_INTERNAL_SERVICE_TOKEN", process.env, config), "env");
  });

  it("ignores env and ConfigService in production when the database has no row", () => {
    process.env.NODE_ENV = "production";
    const fromEnv = `env-${randomBytes(4).toString("hex")}`;
    process.env.FINANCE_INTERNAL_SERVICE_TOKEN = fromEnv;
    const config = { get: (name: string) => (name === "FINANCE_INTERNAL_SERVICE_TOKEN" ? fromEnv : undefined) };
    assert.equal(secretSource("FINANCE_INTERNAL_SERVICE_TOKEN", process.env, config), "missing");
    assert.equal(secretMatches("FINANCE_INTERNAL_SERVICE_TOKEN", fromEnv), false);
    assert.throws(
      () => getSecret("FINANCE_INTERNAL_SERVICE_TOKEN", process.env, config),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /FINANCE_INTERNAL_SERVICE_TOKEN is required in production/);
        assert.equal(err.message.includes(fromEnv), false);
        return true;
      },
    );
    const saved = MANAGED_SECRET_NAMES.map((name) => [name, process.env[name]] as const);
    const fromJwt = `jwt-${randomBytes(4).toString("hex")}`;
    process.env.ERA_JWT_SECRET = fromJwt;
    assert.throws(() => cachedSecret("ERA_JWT_SECRET"), /ERA_JWT_SECRET is required in production/);
    replaceManagedSecretsSnapshot(
      new Map([
        [
          "ERA_JWT_SECRET",
          {
            value: "snapshot-jwt",
            previous: null,
            previousValidUntilMs: null,
            rotatedAt: null,
          },
        ],
      ]),
    );
    assert.equal(cachedSecret("ERA_JWT_SECRET"), "snapshot-jwt");
    assert.equal(cachedSecret("ERA_JWT_SECRET"), "snapshot-jwt");
    replaceManagedSecretsSnapshot(new Map(), Date.parse("2026-12-10T09:00:00.000Z"));
    assert.equal(process.env.FINANCE_INTERNAL_SERVICE_TOKEN, undefined);
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it("accepts the previous value only inside the rotation window", async () => {
    process.env.ERA_SECRETS_MASTER_KEY = MASTER;
    delete process.env.FINANCE_INTERNAL_SERVICE_TOKEN;
    const store = memoryStore();
    setSecretStoreForTests(store);
    const now = Date.parse("2026-12-10T08:00:00.000Z");
    await rotateManagedSecret("FINANCE_INTERNAL_SERVICE_TOKEN", now);
    const current = getSecret("FINANCE_INTERNAL_SERVICE_TOKEN");
    const previous = `seed-${randomBytes(4).toString("hex")}`;
    const key = masterKeyBytes(MASTER);
    store.rows[0] = {
      ...store.rows[0],
      previousCiphertext: encryptManagedSecret(previous, "FINANCE_INTERNAL_SERVICE_TOKEN", key),
      previousValidUntil: new Date(now + ROTATION_WINDOW_MS),
    };
    resetManagedSecretsForTests();
    const { refreshManagedSecrets } = await import("./store");
    await refreshManagedSecrets();
    assert.equal(secretMatches("FINANCE_INTERNAL_SERVICE_TOKEN", current, now + 1_000), true);
    assert.equal(secretMatches("FINANCE_INTERNAL_SERVICE_TOKEN", previous, now + 1_000), true);
    assert.equal(
      secretMatches("FINANCE_INTERNAL_SERVICE_TOKEN", previous, now + ROTATION_WINDOW_MS + 1),
      false,
    );
    assert.equal(secretMatches("FINANCE_INTERNAL_SERVICE_TOKEN", "other-token", now + 1_000), false);
  });

  it("refuses manual rotation of keyring secrets and reloads after a shared-token rotate", async () => {
    process.env.ERA_SECRETS_MASTER_KEY = MASTER;
    process.env.PII_ENCRYPTION_KEY = `pii-${randomBytes(4).toString("hex")}`;
    const store = memoryStore();
    setSecretStoreForTests(store);
    await assert.rejects(
      () => rotateManagedSecret("PII_ENCRYPTION_KEY"),
      (err: unknown) => err instanceof SecretRotationLockedError,
    );
    await assert.rejects(
      () => rotateManagedSecret("HOTEL_SECRET_BOX_KEY"),
      (err: unknown) => err instanceof SecretRotationLockedError,
    );
    delete process.env.BANK_DBO_OTP_PEPPER;
    const first = await rotateManagedSecret("BANK_DBO_OTP_PEPPER", Date.parse("2026-12-10T08:00:00.000Z"));
    const firstValue = getSecret("BANK_DBO_OTP_PEPPER");
    const second = await rotateManagedSecret("BANK_DBO_OTP_PEPPER", Date.parse("2026-12-10T08:00:01.000Z"));
    const secondValue = getSecret("BANK_DBO_OTP_PEPPER");
    assert.notEqual(firstValue, secondValue);
    assert.equal(
      secretMatches("BANK_DBO_OTP_PEPPER", firstValue, Date.parse("2026-12-10T08:00:02.000Z")),
      true,
    );
    assert.notEqual(first.rotatedAt, second.rotatedAt);
    const status = await listManagedSecretStatus();
    const pii = status.find((row) => row.name === "PII_ENCRYPTION_KEY");
    const pepper = status.find((row) => row.name === "BANK_DBO_OTP_PEPPER");
    assert.equal(pii?.rotation, "keyring");
    assert.equal(status.find((row) => row.name === "HOTEL_SECRET_BOX_KEY")?.rotation, "data-key");
    assert.equal(pii?.source, "env");
    assert.equal(pepper?.source, "db");
    assert.equal(JSON.stringify(status).includes(secondValue), false);
    delete process.env.PII_ENCRYPTION_KEY;
    delete process.env.BANK_DBO_OTP_PEPPER;
  });
});
