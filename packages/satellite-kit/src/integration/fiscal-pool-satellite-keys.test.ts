import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import {
  FISCAL_QUEUE_POOL_BY_APP,
  FISCAL_QUEUE_POOL_SOURCE_FILES,
} from "./fiscal-pool-satellite-keys.js";

const repoRoot = path.resolve(__dirname, "../../../..");
const orchPricingSeed = path.join(
  repoRoot,
  "era-orchestrator/packages/database/prisma/lib/core/pricing-module-seed.ts",
);

function readSource(app: keyof typeof FISCAL_QUEUE_POOL_SOURCE_FILES): string {
  const rel = FISCAL_QUEUE_POOL_SOURCE_FILES[app];
  return fs.readFileSync(path.join(repoRoot, rel), "utf8");
}

describe("fiscal queue pool satelliteKey contract", () => {
  it("matches kit INDUSTRY_MODULE_BY_APP and orchestrator pricing SATELLITE keys", () => {
    const seed = fs.readFileSync(orchPricingSeed, "utf8");
    for (const [app, key] of Object.entries(FISCAL_QUEUE_POOL_BY_APP)) {
      const src = readSource(app as keyof typeof FISCAL_QUEUE_POOL_SOURCE_FILES);
      assert.match(
        src,
        new RegExp(`satelliteKey:\\s*["\']${key}["\']`),
        `${app} pool fetch must pass satelliteKey ${key}`,
      );
      assert.match(seed, new RegExp(`key:\\s*["\']${key}["\']`), `orchestrator seed must define ${key}`);
    }
  });
});