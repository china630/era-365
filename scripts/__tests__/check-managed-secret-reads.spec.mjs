import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  bootCallOrderOk,
  catalogEnvReadsOnLine,
  fileReadsCatalog,
  missingBootCalls,
  scanRepoTopLevelSecretCalls,
  scanTextForEnvReads,
  topLevelSecretCalls,
} from "../check-managed-secret-reads.mjs";

test("flags a catalog read and ignores assignment, key ids, and the allow comment", () => {
  assert.deepEqual(
    catalogEnvReadsOnLine('  const t = process.env.AUTH_JWT_SECRET?.trim() ?? "";'),
    ["AUTH_JWT_SECRET"],
  );
  assert.deepEqual(catalogEnvReadsOnLine("process.env.AUTH_JWT_SECRET = next;"), []);
  assert.deepEqual(catalogEnvReadsOnLine("const id = process.env.PII_ENCRYPTION_KEY_ID;"), []);
  assert.deepEqual(
    catalogEnvReadsOnLine(
      'process.env.ERA_JWT_SECRET // managed-secrets-env:allow operator env, not the prod process',
    ),
    [],
  );
  const hits = scanTextForEnvReads(
    'const token = process.env.BANK_CORE_SERVICE_TOKEN;\n',
    "era-bank-dbo/lib/engine-dbo-client.ts",
  );
  assert.equal(hits.length, 1);
  assert.equal(hits[0].name, "BANK_CORE_SERVICE_TOKEN");
});

test("staff middleware counts as a catalog read and a referral redirect does not", () => {
  assert.equal(
    fileReadsCatalog(
      'import { createSatelliteStaffMiddleware } from "@era/satellite-kit/auth/middleware-edge";\n',
    ),
    true,
  );
  assert.equal(
    fileReadsCatalog(
      'import { redirectReferralToOrchestratorRegister } from "@era/satellite-kit/auth/middleware-edge";\n',
    ),
    false,
  );
  assert.equal(fileReadsCatalog('getSecret("DATA_HUB_SERVICE_TOKEN")\n'), true);
});

test("bootManagedSecrets must be called before onSatelliteBoot and NestFactory", () => {
  assert.equal(
    bootCallOrderOk("await bootManagedSecrets();\nawait onSatelliteBoot();"),
    true,
  );
  assert.equal(
    bootCallOrderOk("await onSatelliteBoot();\nawait bootManagedSecrets();"),
    false,
  );
  assert.equal(
    bootCallOrderOk("await bootManagedSecrets();\nawait NestFactory.create(App);"),
    true,
  );
  assert.equal(
    bootCallOrderOk("await NestFactory.create(App);\nawait bootManagedSecrets();"),
    false,
  );
  assert.equal(bootCallOrderOk("await bootManagedSecrets();"), true);
  assert.equal(bootCallOrderOk("await onSatelliteBoot();"), false);
});

test("getSecret outside a function is a boot crash", () => {
  assert.equal(
    topLevelSecretCalls('const token = getSecret("CONTROL_PLANE_SERVICE_TOKEN");\n').length,
    1,
  );
  assert.equal(
    topLevelSecretCalls('class S {\n  token = getSecret("AUTH_JWT_SECRET");\n}\n').length,
    1,
  );
  assert.equal(
    topLevelSecretCalls('export function read() {\n  return getSecret("AUTH_JWT_SECRET");\n}\n').length,
    0,
  );
  assert.equal(
    topLevelSecretCalls('const read = () => getSecret("AUTH_JWT_SECRET");\n').length,
    0,
  );
  assert.equal(
    topLevelSecretCalls('function getSecret() { return ""; }\ngetSecret();\n').length,
    1,
  );
});

test("the repo has no top-level managed secret reads", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  assert.deepEqual(scanRepoTopLevelSecretCalls(root), []);
});

test("every cutover service loads managed secrets at startup", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  assert.deepEqual(missingBootCalls(root), []);
});
