#!/usr/bin/env node
/**
 * Scan tracked text files for known secret fingerprints / exact values / generic
 * hardcoded credential literals. Never prints secret values.
 *
 * Usage:
 *   node scripts/check-no-known-secrets.mjs            # fingerprint + generic
 *   node scripts/check-no-known-secrets.mjs --local     # exact from known-values
 *   node scripts/check-no-known-secrets.mjs --generic   # class patterns only
 *   node scripts/check-no-known-secrets.mjs --env-examples
 *   node scripts/check-no-known-secrets.mjs --fingerprint
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import {
  scanAllEnvExamples,
} from "./secrets-scrub/env-example-placeholders.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FP_PATH = path.join(ROOT, "scripts/secrets-scrub/known-fingerprints.json");
const KNOWN_PATH = path.join(ROOT, "tmp/secrets-scrub/known-values.json");

const args = new Set(process.argv.slice(2));
const wantLocal = args.has("--local") || args.has("--exact");
const wantGeneric = args.has("--generic") || (!args.has("--fingerprint") && !wantLocal && !args.has("--env-examples"));
const wantFingerprint =
  args.has("--fingerprint") ||
  (!wantLocal && !args.has("--env-examples") && !args.has("--generic-only"));
const wantEnvExamples =
  args.has("--env-examples") ||
  (!args.has("--fingerprint") && !wantLocal && !args.has("--generic") && !args.has("--generic-only"));

const SKIP_DIR_PARTS = new Set([
  "node_modules",
  ".next",
  "dist",
  "build",
  "coverage",
  "playwright-report",
  "test-results",
  ".git",
  "generated",
]);

const SKIP_FILES = new Set([
  "package-lock.json",
  "known-fingerprints.json",
  "known-values.json",
]);

/** Paths that store fingerprint corpus / capture tooling — never report hits there. */
const SKIP_SCAN_PATHS = new Set([
  "scripts/secrets-scrub/known-fingerprints.json",
  "scripts/secrets-scrub/capture-known-values.mjs",
]);

/**
 * Fingerprint false positives / intentional denylists: path → ids to ignore.
 * Use "*" to skip every fingerprint id on that path (folklore denylist files).
 * password.ts: dummy scrypt hex can contain mgmt-default as a substring token.
 */
const FP_ALLOW_BY_PATH = new Map([
  ["packages/satellite-kit/src/auth/password.ts", new Set(["mgmt-default"])],
  ["packages/satellite-kit/src/tenancy/folklore-s2s-token.ts", new Set(["*"])],
  [
    "packages/satellite-kit/src/tenancy/folklore-s2s-token.test.ts",
    new Set(["*"]),
  ],
  [
    "packages/satellite-kit/src/tenancy/desired-state-pull.test.ts",
    new Set(["*"]),
  ],
  [
    "packages/satellite-kit/src/tenancy/resolve-orchestrator-url.test.ts",
    new Set(["*"]),
  ],
  [
    "era-orchestrator/apps/api/src/admin/satellite-org-bind-sync.service.ts",
    new Set(["*"]),
  ],
  [
    "era-bank-core/apps/api/src/auth/bank-auth.guard.ts",
    new Set(["*"]),
  ],
]);

const SKIP_PATH_RE =
  /(^|\/)(scripts\/__tests__|node_modules|\.next|dist|build|coverage|playwright-report)(\/|$)/;

const COMPOSE_DEFAULT_FILE_RE = /(^|\/)docker-compose[^/]*\.ya?ml$/i;

/**
 * Compose keys matched by a broad JWT/… filter that are public claims / modes,
 * not secrets. Fingerprints may exist from earlier capture; never report them.
 */
const COMPOSE_PUBLIC_CLAIM_KEY_RE =
  /^compose-default:(ERA_JWT_ISSUER|ERA_JWT_AUDIENCE_[A-Z0-9_]+|ERA_JWT_JWKS_URL|ERA_JWT_SIGNING_MODE|ERA_JWT_VERIFY_MODE)(:|$)/i;

function normPath(file) {
  return file.replace(/\\/g, "/");
}

function shouldSkipHit(file, id) {
  const rel = normPath(file);
  if (SKIP_SCAN_PATHS.has(rel)) return true;
  if (typeof id === "string" && COMPOSE_PUBLIC_CLAIM_KEY_RE.test(id)) {
    return true;
  }
  if (COMPOSE_DEFAULT_FILE_RE.test(rel)) {
    // docker-compose*.yml is the SoT for local compose defaults (compose-default:*
    // and overlapping env-example:* folklore tokens). Allowed to remain.
    return true;
  }
  const allowIds = FP_ALLOW_BY_PATH.get(rel);
  if (allowIds && typeof id === "string") {
    if (allowIds.has("*") || allowIds.has(id)) return true;
  }
  return false;
}

/** Keys that look secret-ish but are document IDs / UI / design tokens / storage names. */
const GENERIC_KEY_FALSE_POSITIVE_RE =
  /^(passport|passive|passenger|passing|pinTitle|pinHint|pinWrong|pinLess|fillLoginPassword|tokens|hotel_housekeeping|HOUSEKEEPING_MANAGE|cronSecretEnv|pinYmd|spineLevel|SPINE_LEVEL|SPINE_FULL)$/i;

/** Key suffixes/shapes that are config names, not credential literals. */
const GENERIC_KEY_NON_SECRET_RE =
  /(_KEY|_PATH|_PREFIX|_COOKIE_KEY|_MAPPING|MAPPING_CODE|Ymd)([_A-Z0-9]*)$/i;

const PLACEHOLDER_RE =
  /^(CHANGE[_-]ME|<.*>|\$\{|your-|replace|example|xxx|ci-only-|dev-|generate|openssl|sso:no-password|WEBHOOK_SECRET|CONNECTION_PUBLIC_ID|erafinance_)/i;

/** UI labels / natural-language copy (letters + spaces/punct, no credential entropy). */
const UI_LABEL_VALUE_RE =
  /^[\p{L}\p{M}\s.''""«»!?:,;-]+$/u;

const ENV_READ_RE = /process\.env|os\.Getenv|secrets\.|\$\{|getenv\(/i;

const CONTEXT_RE = /\b(pin|pass|pwd|code|secret|token|password|passwd)\b/i;

const SHORT_LEN = 8;

const hits = [];

function sha256Salted(salt, value) {
  return crypto
    .createHash("sha256")
    .update(`${salt}:${value}`, "utf8")
    .digest("hex");
}

function loadFingerprints() {
  if (!fs.existsSync(FP_PATH)) {
    console.error("missing known-fingerprints.json — run secrets:capture first");
    process.exit(2);
  }
  return JSON.parse(fs.readFileSync(FP_PATH, "utf8"));
}

function loadKnownValues() {
  if (!fs.existsSync(KNOWN_PATH)) return null;
  return JSON.parse(fs.readFileSync(KNOWN_PATH, "utf8"));
}

function listTrackedFiles() {
  const out = execSync("git ls-files -z", { cwd: ROOT, encoding: "buffer" });
  return out
    .toString("utf8")
    .split("\0")
    .filter(Boolean)
    .filter((f) => !SKIP_PATH_RE.test(f.replace(/\\/g, "/")))
    .filter((f) => !SKIP_FILES.has(path.basename(f)))
    .filter((f) => {
      const parts = f.replace(/\\/g, "/").split("/");
      return !parts.some((p) => SKIP_DIR_PARTS.has(p));
    });
}

function isProbablyBinary(buf) {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function hasAllowComment(line) {
  return /secrets-scan:allow\b/.test(line);
}

function leftContextOk(line, idx) {
  const left = line.slice(Math.max(0, idx - 60), idx);
  return CONTEXT_RE.test(left);
}

function tokenBoundary(text, start, end) {
  const before = start === 0 ? "" : text[start - 1];
  const after = end >= text.length ? "" : text[end];
  const ok = (ch) => !ch || !/[A-Za-z0-9]/.test(ch);
  return ok(before) && ok(after);
}

function extractCandidates(content) {
  const cands = new Set();
  // quoted strings
  const qre = /(["'`])((?:\\.|(?!\1).){0,128})\1/g;
  let m;
  while ((m = qre.exec(content)) !== null) {
    const v = m[2].replace(/\\(.)/g, "$1");
    if (v.length >= 4 && v.length <= 128) cands.add(v);
  }
  // KEY=value / KEY: value
  const are = /^[ \t]*[A-Za-z0-9_.-]+\s*[:=]\s*(.+?)\s*$/gm;
  while ((m = are.exec(content)) !== null) {
    let v = m[1].trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (v.length >= 4 && v.length <= 128 && !/\$\{/.test(v)) cands.add(v);
  }
  // bare tokens
  const tre = /[A-Za-z0-9_\-+/=.]{4,128}/g;
  while ((m = tre.exec(content)) !== null) {
    cands.add(m[0]);
  }
  return cands;
}

function addHit(file, line, extra) {
  hits.push({ file, line, ...extra });
}

function scanFingerprint(file, content, fp) {
  const rel = normPath(file);
  if (SKIP_SCAN_PATHS.has(rel)) return;

  const lines = content.split(/\r?\n/);
  const byHash = new Map();
  for (const e of fp.entries) {
    byHash.set(e.sha256, e);
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const cands = extractCandidates(line);
    for (const cand of cands) {
      const entry = byHash.get(sha256Salted(fp.salt, cand));
      if (!entry) continue;
      if (shouldSkipHit(rel, entry.id)) continue;
      // Always require token boundaries (len>=8 used to match bare substrings
      // inside hex / long tokens when candidates overlapped).
      const idx = line.indexOf(cand);
      if (idx < 0) continue;
      if (!tokenBoundary(line, idx, idx + cand.length)) continue;
      if (entry.len < SHORT_LEN) {
        // short: also require password/pin/secret-ish left context
        if (!leftContextOk(line, idx)) continue;
      }
      // no allow escape for fingerprint hits
      addHit(file, i + 1, {
        id: entry.id,
        kind: entry.kind,
        mode: "fingerprint",
      });
    }
  }
}

function scanExact(file, content, known) {
  const rel = normPath(file);
  if (SKIP_SCAN_PATHS.has(rel)) return;

  const lines = content.split(/\r?\n/);
  for (const [id, entry] of Object.entries(known.values || {})) {
    const value = entry.value;
    if (!value) continue;
    if (shouldSkipHit(rel, id)) continue;
    const kind = entry.kind || "token";
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (value.length >= SHORT_LEN) {
        let from = 0;
        while (true) {
          const idx = line.indexOf(value, from);
          if (idx < 0) break;
          from = idx + 1;
          // Same boundary rule as fingerprint: avoid hex/substring noise
          if (!tokenBoundary(line, idx, idx + value.length)) continue;
          addHit(file, i + 1, { id, kind, mode: "exact" });
        }
      } else {
        let from = 0;
        while (true) {
          const idx = line.indexOf(value, from);
          if (idx < 0) break;
          from = idx + 1;
          if (!tokenBoundary(line, idx, idx + value.length)) continue;
          if (!leftContextOk(line, idx)) continue;
          addHit(file, i + 1, { id, kind, mode: "exact" });
        }
      }
    }
  }
}

function scanGeneric(file, content) {
  const lines = content.split(/\r?\n/);
  // assignment of quoted literal to secret-ish key
  // Note: bare `pass` omitted — it matched passport/Passive as false positives.
  const secretKeyBody =
    "(?:pass(?:word|wd|phrase)|pwd|pin|secret|token|api[_-]?key|private[_-]?key)";
  const assignRe = new RegExp(
    `(?:(?:const|let|var)\\s+)?([A-Za-z0-9_]*?${secretKeyBody}[A-Za-z0-9_]*)\\s*[:=]\\s*(["'\`])([^"'\`]{4,})\\2`,
    "gi",
  );
  const propRe = new RegExp(
    `([A-Za-z0-9_]*?${secretKeyBody}[A-Za-z0-9_]*)\\s*:\\s*(["'\`])([^"'\`]{4,})\\2`,
    "gi",
  );

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (ENV_READ_RE.test(line) && !/(["'`])[^"'`]+\1/.test(line.split("||")[0] || "")) {
      // pure env reads are fine; fall-through literals after || still checked below
    }
    if (hasAllowComment(line)) continue;

    for (const re of [assignRe, propRe]) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(line)) !== null) {
        const key = m[1];
        const val = m[3];
        if (GENERIC_KEY_FALSE_POSITIVE_RE.test(key)) continue;
        if (GENERIC_KEY_NON_SECRET_RE.test(key)) continue;
        if (/passport|passive|passenger|passing|spine/i.test(key)) continue;
        if (PLACEHOLDER_RE.test(val)) continue;
        if (/^(true|false|null|undefined)$/i.test(val)) continue;
        // skip if RHS is only env
        const afterEq = line.slice(m.index);
        if (/=\s*process\.env|=\s*os\.Getenv|=\s*secrets\./.test(afterEq)) continue;
        // dynamic template / interpolation — not a fixed secret literal
        if (/\$\{/.test(val) || /\$\{/.test(afterEq.split(/["'`]/)[0] || "")) continue;
        if (line.includes("`") && /\$\{/.test(line)) {
          // template literal assignment (card_${Date.now()}…)
          const tmpl = line.match(/=\s*`([^`]*\$\{[^`]+)`/);
          if (tmpl) continue;
        }
        // skip i18n-ish keys as values
        if (/^[a-z]+(\.[a-z0-9_-]+)+$/i.test(val) && !/\d{4,}/.test(val)) continue;
        // permission / scope codes: admin:staff_pin, screen:admin.access
        if (/^[a-z0-9]+:[a-z0-9_.:-]+$/i.test(val) && !/\d{6,}/.test(val)) continue;
        // env var names used as stringly defaults (JWT_SECRET, DATA_HUB_…)
        if (/^[A-Z][A-Z0-9_]{3,}$/.test(val)) continue;
        // npm package pin (prisma@6.9.0), not a staff PIN
        if (/CLI_PIN$/i.test(key) || /^[a-z0-9_-]+@\d/i.test(val)) continue;
        // UI copy / natural-language labels (no credential entropy)
        if (
          UI_LABEL_VALUE_RE.test(val) &&
          !/[0-9]{4,}/.test(val) &&
          val.length <= 48
        ) {
          continue;
        }
        if (
          /\s/.test(val) &&
          !/[0-9]{4,}/.test(val) &&
          val.length <= 48 &&
          !/^[A-Za-z0-9+/=_-]{16,}$/.test(val)
        ) {
          continue;
        }
        // scrypt/pbkdf stored-hash fixtures (salt:hex) — not live secrets
        if (/passwordHash|pinHash/i.test(key) && /^[0-9a-f]{8,}:[0-9a-f]{16,}$/i.test(val)) {
          continue;
        }
        // ISO dates mistaken for PINs (pinYmd already excluded; keep belt-and-braces)
        if (/^\d{4}-\d{2}-\d{2}/.test(val)) continue;
        // JSDoc / prose shape placeholders
        if (/^\{[a-zA-Z0-9_.]+\}$/.test(val) || /\{[a-zA-Z]+\}\.\{[a-zA-Z]+\}/.test(val)) {
          continue;
        }
        addHit(file, i + 1, {
          key,
          len: val.length,
          mode: "generic",
        });
      }
    }

    // NEXT_PUBLIC_*PASSWORD* etc in env examples / next.config / Dockerfile
    if (
      /\.(env|example|yml|yaml|Dockerfile|config\.(js|mjs|ts))$/i.test(file) ||
      /next\.config\./i.test(file) ||
      /Dockerfile/i.test(path.basename(file))
    ) {
      const np = line.match(
        /\b(NEXT_PUBLIC_[A-Z0-9_]*(?:PASSWORD|SECRET|TOKEN|PIN|KEY)[A-Z0-9_]*)\s*[:=]/i,
      );
      if (np && !/MAPS?_API_KEY|PUBLIC_KEY|STRIPE_PUBLISHABLE/i.test(np[1])) {
        if (!hasAllowComment(line)) {
          addHit(file, i + 1, {
            key: np[1],
            len: 0,
            mode: "generic-next-public",
          });
        }
      }
    }
  }
}

function scanEnvExamples() {
  for (const h of scanAllEnvExamples(ROOT)) {
    addHit(h.file, h.line, { key: h.key, mode: "env-example", len: h.len });
  }
}

function printHits() {
  // dedupe
  const seen = new Set();
  const unique = [];
  for (const h of hits) {
    const k = `${h.file}:${h.line}:${h.id || h.key || ""}:${h.mode}`;
    if (seen.has(k)) continue;
    seen.add(k);
    unique.push(h);
  }
  for (const h of unique) {
    if (h.mode === "generic" || h.mode === "generic-next-public") {
      console.log(`${h.file}:${h.line}  key=${h.key}  len=${h.len}`);
    } else if (h.mode === "env-example") {
      console.log(`${h.file}:${h.line}  KEY=${h.key}`);
    } else {
      console.log(`${h.file}:${h.line}  id=${h.id}  kind=${h.kind}`);
    }
  }
  console.log(`hits=${unique.length}`);
  return unique.length;
}

function main() {
  const envExamplesOnly = args.has("--env-examples") && !wantFingerprint && !wantGeneric && !wantLocal;

  if (wantEnvExamples && (args.has("--env-examples") || args.size === 0 || wantGeneric)) {
    scanEnvExamples();
  }

  if (envExamplesOnly) {
    const n = printHits();
    process.exit(n > 0 ? 1 : 0);
  }

  const files = listTrackedFiles();
  const fp = wantFingerprint ? loadFingerprints() : null;
  const known = wantLocal ? loadKnownValues() : null;

  if (wantLocal && !known) {
    console.error("tmp/secrets-scrub/known-values.json missing — run secrets:capture");
    process.exit(2);
  }

  for (const file of files) {
    const abs = path.join(ROOT, file);
    let buf;
    try {
      buf = fs.readFileSync(abs);
    } catch {
      continue;
    }
    if (isProbablyBinary(buf)) continue;
    if (buf.length > 2_000_000) continue;
    const content = buf.toString("utf8");
    if (wantFingerprint && fp) scanFingerprint(file, content, fp);
    if (wantLocal && known) scanExact(file, content, known);
    if (wantGeneric) scanGeneric(file, content);
  }

  const n = printHits();
  process.exit(n > 0 ? 1 : 0);
}

main();
