/**
 * Post user-id migration: session principal resolves by PK or transitional controlPlaneUserId.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(root, "packages/satellite-kit/package.json"));
const {
  staffUserMatchesOrchestratorSessionSub,
  prismaStaffUserSubOrControlPlane,
} = require("../../packages/satellite-kit/dist/index.js");

const orchId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const legacyId = "clxxxxxxxxxxxxxxxxxxxxxxxxx";

assert.equal(
  staffUserMatchesOrchestratorSessionSub(
    { id: legacyId, status: "ACTIVE", controlPlaneUserId: orchId },
    orchId,
  ),
  true,
);

assert.equal(
  staffUserMatchesOrchestratorSessionSub(
    { id: orchId, status: "ACTIVE", controlPlaneUserId: orchId },
    orchId,
  ),
  true,
);

assert.deepEqual(
  new Set(prismaStaffUserSubOrControlPlane(orchId).OR.map((c) => JSON.stringify(c))),
  new Set([
    JSON.stringify({ controlPlaneUserId: orchId }),
    JSON.stringify({ id: orchId }),
  ]),
);

console.log("post-migration-staff-auth.spec.mjs: ok");