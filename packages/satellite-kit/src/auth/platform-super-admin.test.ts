import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { platformSuperAdminEmails } from "./platform-super-admin";
import {
  ecosystemDemoPassword,
  platformSuperAdminBootstrapPassword,
} from "./platform-super-admin-bootstrap";

describe("platformSuperAdminBootstrapPassword", () => {
  const prev = {
    cwd: process.cwd(),
    nodeEnv: process.env.NODE_ENV,
    eraEnv: process.env.ERA_ENV,
    bootstrap: process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD,
    eco: process.env.ECOSYSTEM_DEMO_PASSWORD,
    emails: process.env.PLATFORM_SUPER_ADMIN_EMAILS,
  };
  let tmpRoot = "";

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "era-psa-"));
    fs.writeFileSync(
      path.join(tmpRoot, "package.json"),
      JSON.stringify({ name: "era-psa-test" }),
    );
    process.chdir(tmpRoot);
    delete process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD;
    delete process.env.ECOSYSTEM_DEMO_PASSWORD;
    delete process.env.ERA_ENV;
    process.env.NODE_ENV = "test";
  });

  afterEach(() => {
    process.chdir(prev.cwd);
    if (prev.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prev.nodeEnv;
    if (prev.eraEnv === undefined) delete process.env.ERA_ENV;
    else process.env.ERA_ENV = prev.eraEnv;
    if (prev.bootstrap === undefined) {
      delete process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD;
    } else {
      process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD = prev.bootstrap;
    }
    if (prev.eco === undefined) delete process.env.ECOSYSTEM_DEMO_PASSWORD;
    else process.env.ECOSYSTEM_DEMO_PASSWORD = prev.eco;
    if (prev.emails === undefined) delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    else process.env.PLATFORM_SUPER_ADMIN_EMAILS = prev.emails;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("uses env when set (≥12 chars)", () => {
    const pw = randomBytes(9).toString("hex");
    process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD = pw;
    assert.equal(platformSuperAdminBootstrapPassword(), pw);
  });

  it("rejects short env passwords", () => {
    process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD = "short";
    assert.throws(() => platformSuperAdminBootstrapPassword(), /at least 12/);
  });

  it("fails fast in production without env", () => {
    process.env.NODE_ENV = "production";
    assert.throws(
      () => platformSuperAdminBootstrapPassword(),
      /required in production/,
    );
  });

  it("generates once into tmp outside production", () => {
    const a = platformSuperAdminBootstrapPassword();
    const b = platformSuperAdminBootstrapPassword();
    assert.equal(a, b);
    assert.ok(a.length >= 12);
    const credPath = path.join(tmpRoot, "tmp", "era-local-credentials.md");
    assert.ok(fs.existsSync(credPath));
    const text = fs.readFileSync(credPath, "utf8");
    assert.match(text, /^PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD=/m);
    // Never assert the password value in the test output path beyond equality.
  });

  it("ecosystemDemoPassword falls back to bootstrap helper", () => {
    const pw = randomBytes(9).toString("hex");
    process.env.PLATFORM_SUPER_ADMIN_BOOTSTRAP_PASSWORD = pw;
    assert.equal(ecosystemDemoPassword(), pw);
  });

  it("returns empty emails allowlist in production when unset", () => {
    process.env.NODE_ENV = "production";
    delete process.env.PLATFORM_SUPER_ADMIN_EMAILS;
    assert.deepEqual(platformSuperAdminEmails(), []);
  });
});
