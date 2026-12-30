/**
 * Industry Next BFF logout routes must forward access + refresh to Nest (kit helper).
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const SATELLITE_APPS = [
  "era-hotel-pms",
  "era-fnb-pos",
  "era-retail-pos",
  "era-crm",
  "era-clinic",
  "era-logistics",
  "era-construction",
  "era-auto-service",
  "era-wholesale",
  "era-bank",
];

for (const app of SATELLITE_APPS) {
  const routePath = path.join(root, app, "app/api/auth/logout/route.ts");
  const src = readFileSync(routePath, "utf8");
  assert.match(
    src,
    /forwardSatelliteStaffLogoutToNest/,
    `${app} logout must call forwardSatelliteStaffLogoutToNest`,
  );
  assert.match(src, /refreshToken/, `${app} logout must pass refreshToken`);
}