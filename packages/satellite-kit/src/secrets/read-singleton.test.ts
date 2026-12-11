import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

/** Next bundles read.ts into instrumentation, middleware and route chunks separately. */
function freshCopy(): typeof import("./read") {
  const path = require.resolve("./read");
  delete require.cache[path];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("./read") as typeof import("./read");
}

describe("managed secrets snapshot is one per process", () => {
  const prevEnv = process.env.NODE_ENV;
  afterEach(() => {
    freshCopy().resetManagedSecretsForTests();
    (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
  });

  it("a second copy of read.ts sees the snapshot the first copy loaded", () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    const first = freshCopy();
    const second = freshCopy();
    assert.notEqual(first, second);
    const value = "x".repeat(40);
    first.replaceManagedSecretsSnapshot(
      new Map([
        ["AUTH_JWT_SECRET", { value, previous: null, previousValidUntilMs: null, rotatedAt: null }],
      ]) as never,
    );
    assert.equal(second.cachedSecret("AUTH_JWT_SECRET"), value);
    assert.equal(second.getSecret("AUTH_JWT_SECRET"), value);
    assert.notEqual(second.managedSecretsSnapshotAgeMs(), Number.POSITIVE_INFINITY);
  });
});
