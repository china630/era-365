import assert from "node:assert/strict";
import test from "node:test";
import {
  requireComposeSecrets,
  scanComposeSecretDefaults,
} from "../check-compose-secret-defaults.mjs";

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
