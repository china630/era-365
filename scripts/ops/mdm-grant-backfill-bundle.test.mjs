import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");
const hotelCjs = resolve(
  repoRoot,
  "era-hotel-pms/scripts/ops/dist/mdm-person-access-grant-backfill.cjs",
);

describe("mdm grant backfill production bundle", () => {
  it("bundle uses bootManagedSecrets (no plaintext MDM env requirement)", () => {
    const src = readFileSync(hotelCjs, "utf8");
    assert.match(src, /bootManagedSecrets/);
    assert.doesNotMatch(src, /MDM_INTERNAL_SERVICE_TOKEN is required/);
  });

  it("--probe-managed-secrets fails without managed store (no token in env)", () => {
    const run = spawnSync(process.execPath, [hotelCjs, "--probe-managed-secrets"], {
      cwd: repoRoot,
      env: {
        PATH: process.env.PATH ?? "",
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://127.0.0.1:5432/era_satellite",
        CONTROL_PLANE_URL: "http://127.0.0.1:4000",
        ORCHESTRATOR_EVENT_URL: "http://127.0.0.1:4000",
      },
      encoding: "utf8",
    });
    assert.ok(!run.stdout?.includes("probe_ok"));
  });
});