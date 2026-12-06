import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { runScan } from "../check-client-bundle-secrets.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCANNER = path.join(ROOT, "scripts/check-client-bundle-secrets.mjs");

function sha256Salted(salt, value) {
  return crypto
    .createHash("sha256")
    .update(`${salt}:${value}`, "utf8")
    .digest("hex");
}

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "era-bundle-secrets-"));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("fingerprint hit on synthetic chunk; value never printed", () => {
  withTempDir((dir) => {
    const salt = crypto.randomBytes(16).toString("hex");
    const secret = crypto.randomBytes(12).toString("base64url");
    const fpPath = path.join(dir, "known-fingerprints.json");
    fs.writeFileSync(
      fpPath,
      JSON.stringify({
        version: 1,
        salt,
        entries: [
          {
            id: "synth-bundle-secret",
            kind: "password",
            len: secret.length,
            sha256: sha256Salted(salt, secret),
          },
        ],
      }),
    );
    const chunkDir = path.join(dir, "static", "chunks");
    fs.mkdirSync(chunkDir, { recursive: true });
    fs.writeFileSync(
      path.join(chunkDir, "774-synth.js"),
      `var a={ownerPassword:"${secret}"};\n`,
    );

    const lines = [];
    const code = runScan([chunkDir], {
      fingerprintsPath: fpPath,
      knownPath: path.join(dir, "no-known.json"),
      root: dir,
      log: (s) => lines.push(s),
    });
    const out = lines.join("\n");
    assert.equal(code, 1);
    assert.match(out, /id=synth-bundle-secret/);
    assert.equal(out.includes(secret), false);
  });
});

test("clean synthetic chunk exits 0", () => {
  withTempDir((dir) => {
    const salt = crypto.randomBytes(16).toString("hex");
    const fpPath = path.join(dir, "known-fingerprints.json");
    fs.writeFileSync(
      fpPath,
      JSON.stringify({
        version: 1,
        salt,
        entries: [
          {
            id: "unused",
            kind: "password",
            len: 16,
            sha256: sha256Salted(salt, crypto.randomBytes(12).toString("hex")),
          },
        ],
      }),
    );
    const chunkDir = path.join(dir, "chunks");
    fs.mkdirSync(chunkDir, { recursive: true });
    fs.writeFileSync(
      path.join(chunkDir, "clean.js"),
      `export const label="ok";\nexport const n=42;\n`,
    );
    const lines = [];
    const code = runScan([chunkDir], {
      fingerprintsPath: fpPath,
      knownPath: path.join(dir, "missing.json"),
      root: dir,
      log: (s) => lines.push(s),
    });
    assert.equal(code, 0);
    assert.match(lines.join("\n"), /hits=0/);
  });
});

test("generic assignment reports key name without value", () => {
  withTempDir((dir) => {
    const salt = crypto.randomBytes(16).toString("hex");
    const secret = crypto.randomBytes(10).toString("hex");
    const fpPath = path.join(dir, "known-fingerprints.json");
    fs.writeFileSync(
      fpPath,
      JSON.stringify({ version: 1, salt, entries: [] }),
    );
    const chunkDir = path.join(dir, "chunks");
    fs.mkdirSync(chunkDir, { recursive: true });
    fs.writeFileSync(
      path.join(chunkDir, "g.js"),
      `const password="${secret}";\n`,
    );
    const lines = [];
    const code = runScan([chunkDir], {
      fingerprintsPath: fpPath,
      root: dir,
      log: (s) => lines.push(s),
    });
    const out = lines.join("\n");
    assert.equal(code, 1);
    assert.match(out, /key=password/);
    assert.equal(out.includes(secret), false);
  });
});

test("CLI binary parses and requires dirs", () => {
  assert.ok(fs.existsSync(SCANNER));
  const r = spawnSync(process.execPath, [SCANNER], {
    encoding: "utf8",
    cwd: ROOT,
  });
  assert.equal(r.status, 2);
  assert.equal((r.stdout || "").length === 0 || !/\b[A-Za-z0-9+/=]{12,}\b/.test(r.stdout), true);
});

test("generic scan ignores i18n labels, placeholders and minified-code fragments", () => {
  withTempDir((dir) => {
    const fpPath = path.join(dir, "known-fingerprints.json");
    fs.writeFileSync(fpPath, JSON.stringify({ version: 1, salt: "s", entries: [] }));
    const chunkDir = path.join(dir, "chunks");
    fs.mkdirSync(chunkDir, { recursive: true });
    fs.writeFileSync(
      path.join(chunkDir, "labels.js"),
      [
        'auth:{email:"Email",password:"Password",x:1}',
        'auth:{password:"Şifrə",y:2}',
        'auth:{password:"Пароль",z:3}',
        't.password&&(t.password="%filtered%")',
        'throw Error("Unrecognized Formula Token: "+String(E))}var P=["a"]',
      ].join("\n") + "\n",
    );
    const lines = [];
    const code = runScan([chunkDir], {
      fingerprintsPath: fpPath,
      root: dir,
      log: (s) => lines.push(s),
    });
    assert.equal(code, 0, lines.join("\n"));
  });
});

test("scan is linear on multi-MB minified lines (no catastrophic backtracking)", () => {
  withTempDir((dir) => {
    const fpPath = path.join(dir, "known-fingerprints.json");
    fs.writeFileSync(fpPath, JSON.stringify({ version: 1, salt: "s", entries: [] }));
    const chunkDir = path.join(dir, "chunks");
    fs.mkdirSync(chunkDir, { recursive: true });
    // long identifier-like run, many unmatched quotes and many escaped quotes on ONE line
    const line =
      "A".repeat(1_000_000) + "'".repeat(20_000) + '\\"x'.repeat(20_000) + 'a="b"'.repeat(20_000);
    fs.writeFileSync(path.join(chunkDir, "big.js"), line + "\n");
    const t0 = Date.now();
    const code = runScan([chunkDir], { fingerprintsPath: fpPath, root: dir, log: () => {} });
    assert.equal(code, 0);
    assert.ok(Date.now() - t0 < 10_000, `scan took ${Date.now() - t0}ms`);
  });
});
