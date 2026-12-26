/**
 * Unified staff auth — industry satellite cookie contract (smoke).
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { staffSessionCookieName } = require("../../packages/era-contracts/dist/auth/index.js");
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const frontProxy = readFileSync(
  path.join(root, "packages/satellite-kit/runtime/front-proxy-staff-auth.mjs"),
  "utf8",
);

assert.equal(
  staffSessionCookieName("industry_clinic"),
  "era_clinic_session",
);
assert.equal(
  staffSessionCookieName("industry_hotel_pms"),
  "era_hotel_session",
);
assert.match(frontProxy, /\/api\/auth\/agency-/);
assert.match(frontProxy, /refresh-permissions/);

const fnbLogin = readFileSync(
  path.join(root, "era-fnb-pos/nest/native/controllers/auth_login.ts"),
  "utf8",
);
assert.match(fnbLogin, /finishUnifiedStaffLoginCookies/);
assert.doesNotMatch(fnbLogin, /return sendJson\(httpRes, \{[^}]*token:/);

const hotelAgencyPath = path.join(
  root,
  "era-hotel-pms/nest/native/controllers/auth_agency-sso_exchange.ts",
);
try {
  const hotelAgency = readFileSync(hotelAgencyPath, "utf8");
  assert.match(hotelAgency, /agency/i);
} catch {
  assert.fail("hotel agency SSO controller must remain isolated");
}

console.log("satellite-staff-session.spec.mjs: ok");