/**
 * Unit tests for Nest request-tenant guard.
 * Run: node --test scripts/__tests__/check-nest-request-tenant.spec.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  isNestHandlerPath,
  readAllowlistLines,
  runCheck,
  scanSatellite,
} from "../check-nest-request-tenant.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

describe("isNestHandlerPath", () => {
  it("accepts native and generated controllers", () => {
    assert.equal(isNestHandlerPath("era-crm/nest/native/controllers/auth_me.ts"), true);
    assert.equal(isNestHandlerPath("era-crm/nest/generated/auth_login.ts"), true);
    assert.equal(isNestHandlerPath("era-fnb-pos/nest/kit-api.controller.ts"), true);
  });

  it("rejects bridge and tests", () => {
    assert.equal(isNestHandlerPath("era-clinic/nest/bridge.ts"), false);
    assert.equal(isNestHandlerPath("era-clinic/nest/native/controllers/foo.spec.ts"), false);
    assert.equal(isNestHandlerPath("era-clinic/src/lib/session.ts"), false);
  });
});

describe("scanSatellite", () => {
  it("flags bridge session swallow and prisma without tenant wrapper", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "era-nest-tenant-"));
    const sat = "era-sample";
    const satRoot = path.join(tmp, sat);
    fs.mkdirSync(path.join(satRoot, "nest", "native", "controllers"), { recursive: true });
    fs.writeFileSync(
      path.join(satRoot, "nest", "bridge.ts"),
      `export async function runWithStaffTenantIfPresent(_req, fn) {
  try {
    await guard();
  } catch {
    return fn();
  }
}
`,
    );
    fs.writeFileSync(
      path.join(satRoot, "nest", "native", "controllers", "bad.ts"),
      `export async function handler() {
  return prisma.user.findMany();
}
`,
    );
    const cfgDir = path.join(tmp, "cfg");
    fs.mkdirSync(cfgDir);
    fs.writeFileSync(
      path.join(cfgDir, `${sat}.json`),
      JSON.stringify({ enforce: true, allowlist: "empty.txt", backgroundJobs: [] }),
    );
    fs.writeFileSync(path.join(cfgDir, "empty.txt"), "# none\n");

    const config = {
      enforce: true,
      allowlistPath: path.join(cfgDir, "empty.txt"),
      backgroundJobs: [],
    };
    const result = scanSatellite(sat, { root: tmp, config });
    assert.equal(result.enforce, true);
    assert.ok(result.counts.bridgeSwallow >= 1);
    assert.ok(result.counts.prismaWithoutWrapper >= 1);
    assert.ok(result.errors.length >= 2);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("honors allowlist for prisma controllers", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "era-nest-tenant-"));
    const sat = "era-sample";
    const satRoot = path.join(tmp, sat);
    fs.mkdirSync(path.join(satRoot, "nest", "generated"), { recursive: true });
    const rel = `${sat}/nest/generated/auth_refresh.ts`;
    fs.writeFileSync(path.join(satRoot, "nest", "generated", "auth_refresh.ts"), `await prisma.user.findFirst();\n`);
    const allowlistPath = path.join(tmp, "allow.txt");
    fs.writeFileSync(allowlistPath, `${rel}\n`);
    const result = scanSatellite(sat, {
      root: tmp,
      config: { enforce: true, allowlistPath, backgroundJobs: [] },
    });
    assert.equal(result.counts.prismaWithoutWrapper, 0);
    fs.rmSync(tmp, { recursive: true, force: true });
  });
});

describe("runCheck on repo", () => {
  it("passes with F&B enforced and zero enforced failures", () => {
    const outcome = runCheck({ root: repoRoot });
    const fnb = outcome.results.find((r) => r.satelliteDir === "era-fnb-pos");
    assert.ok(fnb);
    assert.equal(fnb.enforce, true);
    assert.equal(fnb.total, 0);
    assert.equal(outcome.ok, true);
  });

  it("readAllowlistLines skips comments and blanks", () => {
    const tmp = path.join(os.tmpdir(), `era-allow-${Date.now()}.txt`);
    fs.writeFileSync(tmp, "# note\n\nera-x/y.ts\n");
    const set = readAllowlistLines(tmp);
    assert.deepEqual(set, new Set(["era-x/y.ts"]));
    fs.unlinkSync(tmp);
  });
});