import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { jobShouldRun, forcesFullCi } from "../ci-required-job-scope.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("jobShouldRun", () => {
  it("always runs orchestrator", () => {
    assert.equal(jobShouldRun("orchestrator", ["era-clinic/a.ts"]), true);
  });

  it("stubs finance and other satellites for a clinic-only diff", () => {
    const files = ["era-clinic/app/page.tsx"];
    assert.equal(jobShouldRun("era-clinic", files), true);
    assert.equal(jobShouldRun("finance", files), false);
    assert.equal(jobShouldRun("era-hotel-pms", files), false);
    assert.equal(jobShouldRun("data-hub", files), false);
    assert.equal(jobShouldRun("bank-core", files), false);
    assert.equal(jobShouldRun("era-bank", files), false);
    assert.equal(jobShouldRun("era-bank-dbo", files), false);
  });

  it("does not treat era-bank-core as era-bank", () => {
    const files = ["era-bank-core/src/main.ts"];
    assert.equal(jobShouldRun("bank-core", files), true);
    assert.equal(jobShouldRun("era-bank", files), false);
  });

  it("does not force the full matrix for the LIS connector release workflow", () => {
    const file = ".github/workflows/lis-connector-release.yml";
    const files = [file, "apps/era-lab-connector/build.ps1", "docs/module-maps/lab-connector.md"];
    assert.equal(forcesFullCi(file), false);
    assert.equal(jobShouldRun("finance", files), false);
    assert.equal(jobShouldRun("era-clinic", files), false);
    assert.equal(jobShouldRun("orchestrator", files), true);
    assert.equal(forcesFullCi(".github/workflows/ci.yml"), true);
    assert.equal(forcesFullCi(".github/workflows/deploy-staging.yml"), true);
    assert.equal(forcesFullCi(".github/workflows/deploy-one-button.yml"), false);
    assert.equal(forcesFullCi(".github/workflows/restore-clinic-db.yml"), false);
    assert.equal(forcesFullCi(".github/workflows/ui-pixel.yml"), false);
    assert.equal(forcesFullCi(".github/workflows/clinic-integration.yml"), false);
  });

  it("keeps ui pixel off pull_request and push", () => {
    const yml = fs.readFileSync(path.join(root, ".github/workflows/ui-pixel.yml"), "utf8");
    assert.match(yml, /workflow_dispatch:/);
    assert.doesNotMatch(yml, /^\s*pull_request:/m);
    assert.doesNotMatch(yml, /^\s*push:/m);
    const ci = fs.readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8");
    assert.equal(ci.includes("test:ui:pixel"), false);
    assert.equal(ci.includes("e2e/ui-pixel"), false);
  });

  it("runs every job when packages, workflows, docker, or a lockfile change", () => {
    for (const file of [
      "packages/satellite-kit/src/index.ts",
      ".github/workflows/ci.yml",
      "docker/scripts/deploy-droplet.sh",
      "package-lock.json",
      "era-clinic/package-lock.json",
    ]) {
      assert.equal(forcesFullCi(file), true, file);
      assert.equal(jobShouldRun("finance", [file]), true, file);
    }
  });

  it("runs every job for an empty diff or ci-full", () => {
    assert.equal(jobShouldRun("finance", []), true);
    assert.equal(jobShouldRun("finance", ["era-clinic/a.ts"], { full: true }), true);
  });

  it("keeps paused apps stubbed even for ci-full, packages, and their own diff", () => {
    for (const job of ["era-logistics", "era-construction", "era-auto-service", "era-wholesale", "era-bank", "era-bank-dbo"]) {
      assert.equal(jobShouldRun(job, [], { full: true }), false, job);
      assert.equal(jobShouldRun(job, ["packages/satellite-kit/src/index.ts"], { full: true }), false, job);
      assert.equal(jobShouldRun(job, [`${job}/src/a.ts`], { full: true }), false, job);
    }
    assert.equal(jobShouldRun("bank-core", ["era-bank-core/src/main.ts"], { full: true }), true);
  });

  it("runs era-crm when unpaused (own diff and ci-full)", () => {
    assert.equal(jobShouldRun("era-crm", ["era-crm/app/page.tsx"]), true);
    assert.equal(jobShouldRun("era-crm", [], { full: true }), true);
    assert.equal(jobShouldRun("era-crm", ["packages/satellite-kit/src/index.ts"], { full: true }), true);
  });

  it("runs an unknown job key", () => {
    assert.equal(jobShouldRun("not-a-job", ["era-clinic/a.ts"]), true);
  });
});
