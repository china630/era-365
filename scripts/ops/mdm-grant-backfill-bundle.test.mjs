import assert from "node:assert/strict";
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "../..");
const kitPkg = resolve(repoRoot, "packages/satellite-kit/package.json");
const hotelSrc = resolve(
  repoRoot,
  "era-hotel-pms/scripts/ops/dist/mdm-person-access-grant-backfill.cjs",
);
const clinicSrc = resolve(
  repoRoot,
  "era-clinic/scripts/ops/dist/mdm-person-access-grant-backfill.cjs",
);

function prodEnv(extra = {}) {
  return {
    PATH: process.env.PATH ?? "",
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://127.0.0.1:5432/era_satellite",
    CONTROL_PLANE_URL: "http://127.0.0.1:4000",
    ORCHESTRATOR_EVENT_URL: "http://127.0.0.1:4000",
    ...extra,
  };
}

function makeSplitLayout(bundleSrc, bundleName) {
  const root = mkdtempSync(join(tmpdir(), "mdm-backfill-split-"));
  const appDir = join(root, "app");
  const kitDir = join(root, "packages", "satellite-kit");
  mkdirSync(join(appDir, "node_modules", "@prisma", "client"), { recursive: true });
  mkdirSync(join(kitDir, "node_modules"), { recursive: true });

  copyFileSync(bundleSrc, join(appDir, bundleName));
  copyFileSync(join(repoRoot, "packages/satellite-kit/package.json"), join(kitDir, "package.json"));

  const pkgPg = resolve(repoRoot, "packages/satellite-kit/node_modules/pg");
  const repoPg = resolve(repoRoot, "node_modules/pg");
  const pgSource = [pkgPg, repoPg].find((p) => {
    try {
      readFileSync(join(p, "package.json"));
      return true;
    } catch {
      return false;
    }
  });
  assert.ok(pgSource, "pg must exist under repo node_modules for split-layout test");
  cpSync(pgSource, join(kitDir, "node_modules", "pg"), { recursive: true });

  return {
    root,
    bundlePath: join(appDir, bundleName),
    cwd: appDir,
    kitPackageJson: join(kitDir, "package.json"),
    cleanup() {
      rmSync(root, { recursive: true, force: true });
    },
  };
}

describe("mdm grant backfill production bundle", () => {
  it("bundle uses bootManagedSecrets (no plaintext MDM env requirement)", () => {
    const src = readFileSync(hotelSrc, "utf8");
    assert.match(src, /bootManagedSecrets/);
    assert.doesNotMatch(src, /MDM_INTERNAL_SERVICE_TOKEN is required/);
    assert.match(src, /installBackfillContainerModuleLayout/);
  });

  for (const [label, src] of [
    ["hotel", hotelSrc],
    ["clinic", clinicSrc],
  ]) {
    it(`${label}: split container layout — probe exits nonzero when secrets boot fails`, () => {
      const layout = makeSplitLayout(src, "mdm-person-access-grant-backfill.cjs");
      try {
        const run = spawnSync(
          process.execPath,
          [layout.bundlePath, "--probe-managed-secrets"],
          {
            cwd: layout.cwd,
            env: prodEnv({ ERA_BACKFILL_KIT_PACKAGE_JSON: layout.kitPackageJson }),
            encoding: "utf8",
          },
        );
        assert.notEqual(run.status, 0, `expected nonzero exit, stderr=${run.stderr?.slice(0, 400)}`);
        assert.ok(!run.stdout?.includes("probe_ok"));
      } finally {
        layout.cleanup();
      }
    });
  }
});