import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const kitDist = path.join(root, "packages/satellite-kit/dist/auth/staff-session-revocation.js");

function loadKit() {
  return import(kitDist);
}

test("shared Redis session revocation (Finance + satellite kit)", async (t) => {
  const redisUrl =
    process.env.STAFF_SESSION_REVOCATION_REDIS_URL?.trim() ||
    process.env.REDIS_URL?.trim();
  if (!redisUrl) {
    t.skip("STAFF_SESSION_REVOCATION_REDIS_URL / REDIS_URL not set");
    return;
  }
  process.env.STAFF_SESSION_REVOCATION_REDIS = "1";
  process.env.STAFF_SESSION_REVOCATION_REDIS_URL = redisUrl;
  process.env.REDIS_URL = redisUrl;

  execFileSync("npm", ["run", "build"], {
    cwd: path.join(root, "packages/satellite-kit"),
    stdio: "ignore",
  });

  const kit = await loadKit();
  kit.clearStaffSessionRevocationsForTests();
  const sid = randomUUID();
  const exp = Date.now() + 120_000;
  await kit.revokeStaffSessionSid(sid, exp);
  assert.equal(await kit.isStaffSessionSidRevoked(sid), true);

  kit.clearStaffSessionRevocationsForTests();
  const again = await loadKit();
  assert.equal(await again.isStaffSessionSidRevoked(sid), true);
});