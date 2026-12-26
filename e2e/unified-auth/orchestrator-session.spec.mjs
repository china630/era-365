import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repo = path.resolve(import.meta.dirname, "../..");

describe("unified auth orchestrator session (static contract)", () => {
  it("documents verify-credentials internal route", () => {
    const src = fs.readFileSync(
      path.join(
        repo,
        "era-orchestrator/apps/api/src/auth/internal-auth.controller.ts",
      ),
      "utf8",
    );
    assert.match(src, /verify-credentials/);
    assert.match(src, /internal\/v1\/auth/);
  });

  it("shared staff login form is exported from satellite-kit ui", () => {
    const src = fs.readFileSync(
      path.join(repo, "packages/satellite-kit/src/ui/index.ts"),
      "utf8",
    );
    assert.match(src, /StaffLoginForm/);
  });
});