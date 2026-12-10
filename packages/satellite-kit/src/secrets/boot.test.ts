import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, describe, it } from "node:test";
import { encryptManagedSecret, masterKeyBytes } from "./envelope";
import { getSecret, resetManagedSecretsForTests } from "./read";
import {
  bootManagedSecrets,
  formatManagedSecretsBootFailure,
  managedSecretsRefreshTimerActive,
  setSecretStoreForTests,
  stopManagedSecretsRefreshForTests,
  type SecretRow,
  type SecretStore,
} from "./store";

const MASTER = randomBytes(32).toString("hex");

function failingStore(fail: () => Error): SecretStore & { lists: number } {
  const state = { lists: 0 };
  return {
    get lists() {
      return state.lists;
    },
    async list() {
      state.lists += 1;
      throw fail();
    },
    async upsert() {
      return undefined;
    },
  };
}

describe("bootManagedSecrets", () => {
  const prevNode = process.env.NODE_ENV;
  const prevMaster = process.env.ERA_SECRETS_MASTER_KEY;
  const prevUrl = process.env.DATABASE_URL;
  const prevDb = process.env.ORCHESTRATOR_DB;
  const prevToken = process.env.CONTROL_PLANE_SERVICE_TOKEN;

  afterEach(async () => {
    if (prevNode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNode;
    if (prevMaster === undefined) delete process.env.ERA_SECRETS_MASTER_KEY;
    else process.env.ERA_SECRETS_MASTER_KEY = prevMaster;
    if (prevUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevUrl;
    if (prevDb === undefined) delete process.env.ORCHESTRATOR_DB;
    else process.env.ORCHESTRATOR_DB = prevDb;
    if (prevToken === undefined) delete process.env.CONTROL_PLANE_SERVICE_TOKEN;
    else process.env.CONTROL_PLANE_SERVICE_TOKEN = prevToken;
    setSecretStoreForTests(null);
    resetManagedSecretsForTests();
    await stopManagedSecretsRefreshForTests();
  });

  it("redacts connection strings and key material from the boot log", () => {
    const password = "test-password-not-real";
    const hex = "ab".repeat(32);
    const env = {
      DATABASE_URL: `postgresql://tester:${password}@127.0.0.1:5432/era_orchestrator`,
    } as NodeJS.ProcessEnv;
    const line = formatManagedSecretsBootFailure(
      Object.assign(
        new Error(`connect failed postgresql://tester:${password}@127.0.0.1:5432/era_orchestrator ${hex}`),
        { code: "ECONNREFUSED" },
      ),
      env,
    );
    assert.equal(line.includes(password), false);
    assert.equal(line.includes(hex), false);
    assert.match(line, /code=ECONNREFUSED/);
    assert.match(line, /db=era_orchestrator/);
    assert.match(line, /postgresql:\/\/redacted/);
  });

  it("starts after a failed attempt and keeps the periodic refresh", async () => {
    process.env.NODE_ENV = "production";
    process.env.ERA_SECRETS_MASTER_KEY = MASTER;
    delete process.env.CONTROL_PLANE_SERVICE_TOKEN;
    const key = masterKeyBytes(MASTER);
    const token = `tok-${randomBytes(4).toString("hex")}`;
    let lists = 0;
    let clock = 0;
    const store: SecretStore = {
      async list() {
        lists += 1;
        if (lists === 1) {
          assert.throws(
            () => getSecret("CONTROL_PLANE_SERVICE_TOKEN"),
            /CONTROL_PLANE_SERVICE_TOKEN is required in production/,
          );
          throw Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), {
            code: "ECONNREFUSED",
          });
        }
        const row: SecretRow = {
          name: "CONTROL_PLANE_SERVICE_TOKEN",
          ciphertext: encryptManagedSecret(token, "CONTROL_PLANE_SERVICE_TOKEN", key),
          previousCiphertext: null,
          previousValidUntil: null,
          rotatedAt: new Date("2026-12-10T00:00:00.000Z"),
        };
        return [row];
      },
      async upsert() {
        return undefined;
      },
    };
    setSecretStoreForTests(store);
    await bootManagedSecrets({
      deadlineMs: 10_000,
      intervalMs: 30,
      now: () => clock,
      sleep: async (ms) => {
        clock += ms;
      },
    });
    assert.equal(getSecret("CONTROL_PLANE_SERVICE_TOKEN"), token);
    assert.equal(managedSecretsRefreshTimerActive(), true);
    const afterBoot = lists;
    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.ok(lists > afterBoot);
  });

  it("fails closed in production when every attempt fails", async () => {
    process.env.NODE_ENV = "production";
    process.env.ERA_SECRETS_MASTER_KEY = MASTER;
    let clock = 0;
    const store = failingStore(
      () => Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), { code: "ECONNREFUSED" }),
    );
    setSecretStoreForTests(store);
    await assert.rejects(
      () =>
        bootManagedSecrets({
          deadlineMs: 3_000,
          intervalMs: 60_000,
          now: () => clock,
          sleep: async (ms) => {
            clock += ms;
          },
        }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /\[managed-secrets\] boot refresh failed after/);
        assert.match(err.message, /code=ECONNREFUSED/);
        assert.equal(err.message.includes(MASTER), false);
        return true;
      },
    );
    assert.ok(store.lists >= 2);
    assert.equal(managedSecretsRefreshTimerActive(), true);
  });

  it("does not fail closed outside production", async () => {
    process.env.NODE_ENV = "test";
    process.env.ERA_SECRETS_MASTER_KEY = MASTER;
    const store = failingStore(
      () => Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), { code: "ECONNREFUSED" }),
    );
    setSecretStoreForTests(store);
    await bootManagedSecrets({
      deadlineMs: 10_000,
      intervalMs: 60_000,
      sleep: async () => {
        throw new Error("non-production boot must not retry");
      },
    });
    assert.equal(store.lists, 1);
    assert.equal(managedSecretsRefreshTimerActive(), true);
  });
});
