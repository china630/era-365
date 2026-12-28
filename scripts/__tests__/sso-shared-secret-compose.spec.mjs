/**
 * ERA_SSO_SHARED_SECRET must reach every service that verifies owner SSO launch signatures.
 * Run: node --test scripts/__tests__/sso-shared-secret-compose.spec.mjs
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

const SSO_LINE =
  "ERA_SSO_SHARED_SECRET: ${ERA_SSO_SHARED_SECRET:?ERA_SSO_SHARED_SECRET is required}";

/** Must match docker-compose.yml services that run SSO exchange (consumeSsoSignatureOnce). */
const SSO_SERVICES = [
  "orchestrator",
  "finance-core",
  "hotel-pms",
  "fnb-pos",
  "retail-pos",
  "logistics",
  "construction",
  "crm",
  "auto-service",
  "wholesale",
  "clinic",
  "bank",
];

describe("ERA_SSO_SHARED_SECRET compose wiring", () => {
  it("docker-compose.yml passes required ERA_SSO_SHARED_SECRET to SSO consumers", () => {
    const blocks = serviceBlocks(fs.readFileSync(path.join(root, "docker-compose.yml"), "utf8"));
    for (const service of SSO_SERVICES) {
      const body = blocks.get(service);
      assert.ok(body, `docker-compose.yml missing service ${service}`);
      assert.match(
        body,
        new RegExp(SSO_LINE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
        `${service} must require ERA_SSO_SHARED_SECRET`,
      );
    }
  });

  it("docker-compose.prod.yml merge keeps finance-core SSO secret from base", () => {
    const base = serviceBlocks(fs.readFileSync(path.join(root, "docker-compose.yml"), "utf8"));
    const prod = fs.readFileSync(path.join(root, "docker-compose.prod.yml"), "utf8");
    const prodBlocks = serviceBlocks(prod);
    for (const service of SSO_SERVICES) {
      const merged = `${base.get(service) ?? ""}\n${prodBlocks.get(service) ?? ""}`;
      assert.match(
        merged,
        /ERA_SSO_SHARED_SECRET/,
        `${service}: merged compose must still define ERA_SSO_SHARED_SECRET`,
      );
    }
  });
});