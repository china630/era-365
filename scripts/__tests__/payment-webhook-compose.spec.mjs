/**
 * PAYMENT_WEBHOOK_SECRET must reach only the processes that verify provider webhooks.
 * Run: node --test scripts/__tests__/payment-webhook-compose.spec.mjs
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function serviceBlocks(text) {
  const blocks = new Map();
  let name = null;
  let buf = [];
  const flush = () => {
    if (name) blocks.set(name, buf.join("\n"));
  };
  for (const line of text.split(/\n/)) {
    const m = /^  ([a-z0-9-]+):\s*$/.exec(line);
    if (m) {
      flush();
      name = m[1];
      buf = [];
      continue;
    }
    if (name) buf.push(line);
  }
  flush();
  return blocks;
}

const WEBHOOK_SERVICES = ["orchestrator", "finance-core"];
const LINE = "PAYMENT_WEBHOOK_SECRET: ${PAYMENT_WEBHOOK_SECRET:-}";

describe("PAYMENT_WEBHOOK_SECRET compose wiring", () => {
  for (const file of ["docker-compose.yml", "docker-compose.prod.yml"]) {
    it(`${file} passes the secret only to webhook verifiers`, () => {
      const blocks = serviceBlocks(fs.readFileSync(path.join(root, file), "utf8"));
      for (const service of WEBHOOK_SERVICES) {
        const body = blocks.get(service);
        assert.ok(body, `${file} missing service ${service}`);
        assert.match(body, new RegExp(LINE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
        assert.doesNotMatch(body, /PAYMENT_WEBHOOK_SECRET:.*ERA_JWT_SECRET/);
      }
      for (const [service, body] of blocks) {
        if (WEBHOOK_SERVICES.includes(service)) continue;
        assert.equal(
          body.includes("PAYMENT_WEBHOOK_SECRET"),
          false,
          `${file} service ${service} must not receive PAYMENT_WEBHOOK_SECRET`,
        );
      }
    });
  }
});
