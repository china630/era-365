#!/usr/bin/env node
/**
 * Postgres post-migrate staff session smoke (login, /me, refresh, logout, F&B PIN).
 * Implementation: era-fnb-pos/__tests__/integration/unified-auth-post-migrate.integration.spec.ts
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const run =
  process.env.CI === "true" ||
  process.env.CI === "1" ||
  Boolean(process.env.UNIFIED_AUTH_MIGRATE_DATABASE_URL || process.env.DATABASE_URL);

describe("unified-auth post-migrate auth (postgres)", () => {
  it(
    "era-fnb-pos integration spec",
    { skip: run ? false : "needs DATABASE_URL or CI" },
    () => {
      const fnbDir = path.join(root, "era-fnb-pos");
      const r = spawnSync(
        "npx",
        [
          "jest",
          "--config",
          "jest.integration.config.cjs",
          "--testPathPattern=unified-auth-post-migrate",
          "--ci",
          "--maxWorkers=1",
          "--forceExit",
          "--testTimeout=120000",
        ],
        { cwd: fnbDir, stdio: "inherit", env: process.env },
      );
      if (r.status !== 0) {
        throw new Error(`post-migrate auth integration failed (exit ${r.status})`);
      }
    },
  );
});