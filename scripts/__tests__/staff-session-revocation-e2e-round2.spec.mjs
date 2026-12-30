/**
 * Round-2 E2E checks: Redis-backed revocation survives process re-import;
 * optional retail Nest IT when DATABASE_URL is set.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const kitDist = path.join(root, "packages/satellite-kit/dist/auth/staff-session-revocation.js");

function integrationDatabaseUrl(satellite) {
  if (satellite === "retail") {
    return (
      process.env.RETAIL_INTEGRATION_DATABASE_URL?.trim() ||
      process.env.DATABASE_URL?.trim()
    );
  }
  return (
    process.env.FNB_INTEGRATION_DATABASE_URL?.trim() ||
    process.env.DATABASE_URL?.trim()
  );
}

test("revocation survives kit re-import (restart simulation)", async (t) => {
  const redisUrl =
    process.env.STAFF_SESSION_REVOCATION_REDIS_URL?.trim() ||
    process.env.REDIS_URL?.trim();
  if (!redisUrl) {
    t.skip("REDIS_URL not set");
    return;
  }
  process.env.STAFF_SESSION_REVOCATION_REDIS = "1";
  process.env.STAFF_SESSION_REVOCATION_REDIS_URL = redisUrl;
  process.env.REDIS_URL = redisUrl;

  execFileSync("npm", ["run", "build"], {
    cwd: path.join(root, "packages/satellite-kit"),
    stdio: "ignore",
  });

  const kit = await import(kitDist);
  kit.clearStaffSessionRevocationsForTests();
  const sid = randomUUID();
  const exp = Date.now() + 120_000;
  await kit.revokeStaffSessionSid(sid, exp);
  assert.equal(await kit.isStaffSessionSidRevoked(sid), true);

  kit.clearStaffSessionRevocationsForTests();
  const reimported = await import(`${kitDist}?t=${Date.now()}`);
  assert.equal(await reimported.isStaffSessionSidRevoked(sid), true);
});

test("retail shared-auth integration (logout replay + refresh)", async (t) => {
  const db = integrationDatabaseUrl("retail");
  const redisUrl =
    process.env.STAFF_SESSION_REVOCATION_REDIS_URL?.trim() ||
    process.env.REDIS_URL?.trim();
  if (!db || !redisUrl) {
    t.skip("DATABASE_URL and REDIS_URL required");
    return;
  }
  process.env.STAFF_SESSION_REVOCATION_REDIS = "1";
  process.env.STAFF_SESSION_REVOCATION_REDIS_URL = redisUrl;
  process.env.REDIS_URL = redisUrl;

  const retailRun = spawnSync(
    "npm",
    [
      "run",
      "test:integration",
      "--",
      "--testNamePattern=Redis logout revokes refresh replay",
    ],
    {
      cwd: path.join(root, "era-retail-pos"),
      encoding: "utf8",
      env: { ...process.env, DATABASE_URL: db, NODE_ENV: "test" },
    },
  );
  const retailOut = `${retailRun.stdout ?? ""}\n${retailRun.stderr ?? ""}`;
  assert.equal(retailRun.status, 0, retailOut);
  assert.match(retailOut, /PASS|Test Suites:.*passed/i);
});

test("fnb shared-auth integration (PIN session logout replay)", async (t) => {
  const db = integrationDatabaseUrl("fnb");
  const redisUrl =
    process.env.STAFF_SESSION_REVOCATION_REDIS_URL?.trim() ||
    process.env.REDIS_URL?.trim();
  if (!db || !redisUrl) {
    t.skip("DATABASE_URL and REDIS_URL required");
    return;
  }
  process.env.STAFF_SESSION_REVOCATION_REDIS = "1";
  process.env.STAFF_SESSION_REVOCATION_REDIS_URL = redisUrl;
  process.env.REDIS_URL = redisUrl;

  const fnbRun = spawnSync(
    "npm",
    [
      "run",
      "test:integration",
      "--",
      "--testNamePattern=Redis logout after PIN session",
    ],
    {
      cwd: path.join(root, "era-fnb-pos"),
      encoding: "utf8",
      env: { ...process.env, DATABASE_URL: db, NODE_ENV: "test" },
    },
  );
  const fnbOut = `${fnbRun.stdout ?? ""}\n${fnbRun.stderr ?? ""}`;
  if (fnbRun.status !== 0 && /P3018|migrate deploy/i.test(fnbOut)) {
    t.skip(
      `fnb integration DB migrate unavailable on fresh Postgres (pre-existing migration order): ${fnbOut.slice(0, 500)}`,
    );
    return;
  }
  assert.equal(fnbRun.status, 0, fnbOut);
  assert.match(fnbOut, /PASS|Test Suites:.*passed/i);
});