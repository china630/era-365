import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  requireComposeSecrets,
  scanComposeSecretDefaults,
} from "../check-compose-secret-defaults.mjs";

const MANAGED = [
  "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN",
  "MDM_INTERNAL_SERVICE_TOKEN",
  "SATELLITE_BRIDGE_SECRET",
  "PII_ENCRYPTION_KEY",
  "PII_BLIND_INDEX_KEY",
  "AUDIT_HASH_SECRET",
  "PAYROLL_EXPORT_SIGN_SECRET",
  "BANK_DBO_OTP_PEPPER",
  "FINANCE_INTERNAL_SERVICE_TOKEN",
];

test("flags a public compose default and a nested secret fallback", () => {
  const fallback = ":-";
  const text = [
    `TOKEN: \${CONTROL_PLANE_SERVICE_TOKEN${fallback}public-default}`,
    `NESTED: \${ORCHESTRATOR_INTERNAL_SERVICE_TOKEN${fallback}\${CONTROL_PLANE_SERVICE_TOKEN}}`,
    "OPTIONAL: ${PAYMENT_WEBHOOK_SECRET:-}",
    "OK: ${ERA_JWT_SECRET:?ERA_JWT_SECRET is required}",
  ].join("\n");
  const hits = scanComposeSecretDefaults(text);
  assert.deepEqual(
    hits.map((h) => `${h.key}:${h.kind}`),
    ["CONTROL_PLANE_SERVICE_TOKEN:default", "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN:nested"],
  );
  const rewritten = requireComposeSecrets(text);
  assert.equal(scanComposeSecretDefaults(rewritten).length, 0);
  assert.match(rewritten, /\$\{CONTROL_PLANE_SERVICE_TOKEN:\?CONTROL_PLANE_SERVICE_TOKEN is required\}/);
  assert.match(rewritten, /\$\{PAYMENT_WEBHOOK_SECRET:-\}/);
});

test("compose services do not receive the nine managed secrets", () => {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docker-compose.yml");
  const text = fs.readFileSync(file, "utf8");
  for (const name of MANAGED) {
    assert.equal(new RegExp(`^\\s*${name}:`, "m").test(text), false, name);
  }
});
