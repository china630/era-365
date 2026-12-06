import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  classifySecret,
  isPlaceholder,
  PLACEHOLDERS,
  scrubEnvExampleContent,
  scanEnvExampleContent,
} from "../secrets-scrub/env-example-placeholders.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const WRAPPER = path.join(ROOT, "scripts/check-env-example-placeholders.mjs");
const SCANNER = path.join(ROOT, "scripts/check-no-known-secrets.mjs");

function randHex(bytes = 32) {
  return crypto.randomBytes(bytes).toString("hex");
}

function randBase64(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64");
}

function randPassword(len = 18) {
  // Avoid looking like CHANGE_ME / ci-only- / your- placeholders.
  return `Pw${crypto.randomBytes(Math.ceil(len / 2)).toString("hex").slice(0, len - 2)}`;
}

test("isPlaceholder recognizes empty and known prefixes", () => {
  assert.equal(isPlaceholder(""), true);
  assert.equal(isPlaceholder("CHANGE_ME_x"), true);
  assert.equal(isPlaceholder("<secret>"), true);
  assert.equal(isPlaceholder("${FOO}"), true);
  assert.equal(isPlaceholder("your-token-here"), true);
  assert.equal(isPlaceholder("replace-me"), true);
  assert.equal(isPlaceholder("example-secret"), true);
  assert.equal(isPlaceholder("xxx"), true);
  assert.equal(isPlaceholder("ci-only-demo"), true);
  assert.equal(isPlaceholder(randHex(16)), false);
});

test("classifySecret picks password / hex / base64 / token→hex", () => {
  assert.equal(classifySecret("POSTGRES_PASSWORD", randPassword()), "password");
  assert.equal(classifySecret("ERA_JWT_SECRET", randHex(32)), "hex");
  assert.equal(classifySecret("PII_ENCRYPTION_KEY", randBase64(32)), "base64");
  assert.equal(classifySecret("CONTROL_PLANE_SERVICE_TOKEN", randPassword()), "hex");
});

test("scan + scrub in temp dir with random non-placeholder values", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "era-env-ph-"));
  try {
    const hex = randHex(32);
    const b64 = randBase64(32);
    const pw = randPassword(16);
    const token = `tok_${crypto.randomBytes(12).toString("hex")}`;

    const before = [
      "# sample",
      `POSTGRES_PASSWORD=${pw}`,
      `ERA_JWT_SECRET=${hex}`,
      `PII_ENCRYPTION_KEY=${b64}`,
      `CONTROL_PLANE_SERVICE_TOKEN=${token}`,
      "REDIS_PASSWORD=",
      "ALREADY=CHANGE_ME_keep",
      "PUBLIC_URL=hello",
      "",
    ].join("\n");

    const hits = scanEnvExampleContent(before, "tmp.env.example");
    assert.equal(hits.length, 4);
    assert.deepEqual(
      hits.map((h) => h.key).sort(),
      [
        "CONTROL_PLANE_SERVICE_TOKEN",
        "ERA_JWT_SECRET",
        "PII_ENCRYPTION_KEY",
        "POSTGRES_PASSWORD",
      ].sort(),
    );

    const { content, replacedKeys, counts } = scrubEnvExampleContent(before);
    assert.equal(replacedKeys.length, 4);
    assert.equal(counts.password, 1);
    assert.equal(counts.hex, 2); // JWT hex-shape + token
    assert.equal(counts.base64, 1);

    // Values must not appear in scrubbed content
    assert.equal(content.includes(pw), false);
    assert.equal(content.includes(hex), false);
    assert.equal(content.includes(b64), false);
    assert.equal(content.includes(token), false);

    assert.match(content, new RegExp(`POSTGRES_PASSWORD=${PLACEHOLDERS.password}`));
    assert.match(content, new RegExp(`ERA_JWT_SECRET=${PLACEHOLDERS.hex}`));
    assert.match(
      content,
      new RegExp(`PII_ENCRYPTION_KEY=${PLACEHOLDERS.base64}`),
    );
    assert.match(
      content,
      new RegExp(`CONTROL_PLANE_SERVICE_TOKEN=${PLACEHOLDERS.hex}`),
    );
    assert.match(content, /# generate: openssl rand -hex 32/);
    assert.match(content, /# generate: openssl rand -base64 32/);

    // Idempotent second pass
    const again = scrubEnvExampleContent(content);
    assert.equal(again.replacedKeys.length, 0);
    assert.equal(again.content, content);

    // Empty + CHANGE_ME stay
    assert.match(content, /^REDIS_PASSWORD=$/m);
    assert.match(content, /^ALREADY=CHANGE_ME_keep$/m);

    // Write fixture and ensure no secret leaks into a simulated report
    const report = hits.map((h) => `${h.file}:${h.line} KEY=${h.key}`).join("\n");
    assert.equal(report.includes(pw), false);
    assert.equal(report.includes(hex), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("wrapper and --env-examples scripts parse", () => {
  assert.ok(fs.existsSync(WRAPPER));
  assert.ok(fs.existsSync(SCANNER));
  for (const script of [WRAPPER, SCANNER]) {
    const r = spawnSync(process.execPath, ["--check", script], {
      encoding: "utf8",
    });
    assert.equal(r.status, 0, r.stderr || script);
  }
});

test("isPlaceholder recognises CHANGE_ME and hyphenated change-me forms", () => {
  for (const v of ["change-me-foo", "CHANGE_ME_x", "Change_Me", "change-me-min-32-chars-for-satellites"]) {
    assert.equal(isPlaceholder(v), true, v);
  }
  assert.equal(isPlaceholder("ChangeMeNot1!xxxxxxxxxxxxxxxx"), false);
});
