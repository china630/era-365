#!/usr/bin/env node
/**
 * Capture known secret values into a git-ignored local file and write
 * salted fingerprints (no values) into the tracked fingerprints file.
 *
 * Never prints secret values. Idempotent: merges into existing known-values.json.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const TMP_DIR = path.join(ROOT, "tmp", "secrets-scrub");
const KNOWN_PATH = path.join(TMP_DIR, "known-values.json");
const FP_PATH = path.join(__dirname, "known-fingerprints.json");
const KIOSK_HASH_PATH = path.join(TMP_DIR, "kiosk-pin-hash.txt");

const SECRET_KEY_RE =
  /(SECRET|PASSWORD|PASSPHRASE|TOKEN|API_KEY|PRIVATE_KEY|PIN|SALT|ENCRYPTION_KEY|HASH_KEY)/i;
const PLACEHOLDER_RE =
  /^(CHANGE[_-]ME|<.*>|\$\{.*\}|your-|replace|example|xxx|ci-only-)/i;

function readText(rel) {
  const abs = path.join(ROOT, rel);
  if (fs.existsSync(abs)) return fs.readFileSync(abs, "utf8");
  try {
    return execSync(`git show HEAD:${rel.replace(/\\/g, "/")}`, {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch {
    return null;
  }
}

function extractQuotedAfter(src, pattern) {
  if (!src) return null;
  const m = src.match(pattern);
  return m?.[1] ?? null;
}

function isPlaceholder(v) {
  if (v == null) return true;
  const t = String(v).trim();
  if (!t) return true;
  if (PLACEHOLDER_RE.test(t)) return true;
  if (/^<.*>$/.test(t)) return true;
  return false;
}

function sha256Salted(salt, value) {
  return crypto
    .createHash("sha256")
    .update(`${salt}:${value}`, "utf8")
    .digest("hex");
}

function normalizePemBody(pem) {
  return pem
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
}

function pbkdf2PinHash(pin) {
  const salt = crypto.randomBytes(16);
  const iter = 100_000;
  const hash = crypto.pbkdf2Sync(pin, salt, iter, 32, "sha256");
  return `pbkdf2-sha256$${iter}$${salt.toString("hex")}$${hash.toString("hex")}`;
}

function loadExistingKnown() {
  if (!fs.existsSync(KNOWN_PATH)) return { version: 1, values: {} };
  try {
    return JSON.parse(fs.readFileSync(KNOWN_PATH, "utf8"));
  } catch {
    return { version: 1, values: {} };
  }
}

function loadOrCreateSalt() {
  if (fs.existsSync(FP_PATH)) {
    try {
      const existing = JSON.parse(fs.readFileSync(FP_PATH, "utf8"));
      if (existing?.salt) return existing.salt;
    } catch {
      /* fall through */
    }
  }
  return crypto.randomBytes(16).toString("hex");
}

/** @type {Map<string, { id: string, kind: string, value: string, sources: string[] }>} */
const captured = new Map();

function add(id, kind, value, source) {
  if (value == null || value === "") return false;
  const v = String(value);
  const prev = captured.get(id);
  if (prev) {
    if (!prev.sources.includes(source)) prev.sources.push(source);
    return true;
  }
  captured.set(id, { id, kind, value: v, sources: [source] });
  return true;
}

function captureFixedSources() {
  // mgmt-default — path discrepancy noted: actual is auth/
  {
    const rel = "packages/satellite-kit/src/auth/platform-super-admin.ts";
    const src = readText(rel);
    const v = extractQuotedAfter(
      src,
      /DEFAULT_PASSWORD\s*=\s*["'`]([^"'`]+)["'`]/,
    );
    if (v) add("mgmt-default", "password", v, `${rel}`);
  }

  {
    const rel = "era-clinic/src/lib/staff-provision.ts";
    const src = readText(rel);
    const v = extractQuotedAfter(src, /p\.pin\s*\?\?\s*["'`]([^"'`]+)["'`]/);
    if (v) add("staff-pin-default-4", "pin", v, rel);
  }

  {
    const rel = "era-fnb-pos/src/lib/staff-provision.ts";
    const src = readText(rel);
    const v = extractQuotedAfter(src, /p\.pin\s*\?\?\s*["'`]([^"'`]+)["'`]/);
    if (v) add("staff-pin-default-6", "pin", v, rel);
  }

  {
    const rel = "packages/era-contracts/src/lab-demo.ts";
    const src = readText(rel);
    const owner = extractQuotedAfter(
      src,
      /ownerPassword:\s*["'`]([^"'`]+)["'`]/,
    );
    const cashier = extractQuotedAfter(
      src,
      /cashierPin:\s*["'`]([^"'`]+)["'`]/,
    );
    const waiter = extractQuotedAfter(
      src,
      /waiterPin:\s*["'`]([^"'`]+)["'`]/,
    );
    if (owner) add("lab-demo-owner-password", "password", owner, rel);
    if (cashier) add("lab-demo-cashier-pin", "pin", cashier, rel);
    if (waiter) add("lab-demo-waiter-pin", "pin", waiter, rel);
  }

  {
    const ktRel =
      "apps/clinic-nurse-app/android/app/src/main/java/com/eranurse/MainActivity.kt";
    const kt = readText(ktRel);
    let kiosk =
      extractQuotedAfter(kt, /ADMIN_PIN\s*=\s*["'`]([^"'`]+)["'`]/) ||
      extractQuotedAfter(kt, /ADMIN_PIN\s*=\s*"([^"]+)"/);
    const appRel = "apps/clinic-nurse-app/App.tsx";
    const app = readText(appRel);
    if (!kiosk) {
      kiosk = extractQuotedAfter(
        app,
        /EXPO_PUBLIC_KIOSK_PIN\s*\|\|\s*["'`]([^"'`]+)["'`]/,
      );
    }
    if (kiosk) {
      add("kiosk-pin", "pin", kiosk, ktRel);
      add("kiosk-pin", "pin", kiosk, appRel);
    }
  }

  {
    const rel = "era-bank/prisma/seed-demo.ts";
    const src = readText(rel);
    const v = extractQuotedAfter(
      src,
      /DEMO_PASSWORD\s*=\s*["'`]([^"'`]+)["'`]/,
    );
    if (v) add("bank-demo-password", "password", v, rel);
  }

  {
    const rel = "era-bank-dbo/prisma/seed-demo.ts";
    const src = readText(rel);
    const v = extractQuotedAfter(
      src,
      /DEMO_API_KEY\s*=\s*["'`]([^"'`]+)["'`]/,
    );
    if (v) add("bank-dbo-demo-api-key", "key", v, rel);
  }

  {
    const rel =
      "era-clinic/src/domain/lis/lis-update-dev-private.pem.example";
    const src = readText(rel);
    if (src && /BEGIN [A-Z ]*PRIVATE KEY/.test(src)) {
      const body = normalizePemBody(src);
      if (body) add("connector-key", "key", body, rel);
    }
  }
}

function captureEnvExamples() {
  let listed;
  try {
    listed = execSync(
      'git ls-files "*.example" "*env.example" "*env.production.example" "docker/*.env*" ".env*" "era-finance-core/docker/*"',
      { cwd: ROOT, encoding: "utf8" },
    )
      .split(/\r?\n/)
      .filter(Boolean);
  } catch {
    listed = [];
  }

  for (const rel of listed) {
    if (!/\.example$|\.env(\.|$)|migrate-to-stack\.env$|stack\.local\.env/i.test(rel)) {
      continue;
    }
    if (/\.pem\.example$/i.test(rel)) continue;
    const src = readText(rel);
    if (!src) continue;
    const lines = src.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line || line.trimStart().startsWith("#")) continue;
      const m = line.match(/^([A-Za-z0-9_.-]+)\s*=\s*(.*)$/);
      if (!m) continue;
      const key = m[1];
      if (!SECRET_KEY_RE.test(key)) continue;
      let val = m[2].trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (isPlaceholder(val)) continue;
      const id = `env-example:${rel}:${key}`;
      add(id, "token", val, `${rel}:${i + 1}`);
    }
  }
}

function captureCiLiterals() {
  let workflows;
  try {
    workflows = execSync('git ls-files ".github/workflows/*.yml"', {
      cwd: ROOT,
      encoding: "utf8",
    })
      .split(/\r?\n/)
      .filter(Boolean);
  } catch {
    workflows = [];
  }

  const secretAssign =
    /^\s*([A-Za-z0-9_]*(?:SECRET|PASSWORD|TOKEN|API_KEY|PRIVATE_KEY|PIN|PASSPHRASE|ENCRYPTION_KEY|HASH_KEY|JWT)[A-Za-z0-9_]*)\s*:\s*["']([^"']+)["']\s*$/i;

  for (const rel of workflows) {
    const src = readText(rel);
    if (!src) continue;
    const lines = src.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(secretAssign);
      if (!m) continue;
      const val = m[2];
      if (isPlaceholder(val)) continue;
      if (/^\$\{\{/.test(val)) continue;
      const id = `ci-literal:${rel}:${i + 1}`;
      add(id, "token", val, `${rel}:${i + 1}`);
    }
  }
}

function captureComposeDefaults() {
  const files = ["docker-compose.yml", "docker-compose.prod.yml"].filter(
    (f) => fs.existsSync(path.join(ROOT, f)),
  );
  const secretKey =
    /(SECRET|PASSWORD|TOKEN|API_KEY|PRIVATE_KEY|PIN|PASSPHRASE|ENCRYPTION_KEY|HASH_KEY|JWT)/i;
  // Public JWT claim / mode keys — not secrets even though the name contains JWT.
  const publicClaimKey =
    /^(ERA_JWT_ISSUER|ERA_JWT_AUDIENCE_[A-Z0-9_]+|ERA_JWT_JWKS_URL|ERA_JWT_SIGNING_MODE|ERA_JWT_VERIFY_MODE)$/i;
  const re = /\$\{([A-Za-z0-9_]+):-([^}]+)\}/g;

  for (const rel of files) {
    const src = readText(rel);
    if (!src) continue;
    const lines = src.split(/\r?\n/);
    const counts = new Map();
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      let m;
      const localRe = new RegExp(re.source, "g");
      while ((m = localRe.exec(line)) !== null) {
        const key = m[1];
        if (!secretKey.test(key)) continue;
        if (publicClaimKey.test(key)) continue;
        let def = m[2];
        if (
          (def.startsWith('"') && def.endsWith('"')) ||
          (def.startsWith("'") && def.endsWith("'"))
        ) {
          def = def.slice(1, -1);
        }
        if (isPlaceholder(def)) continue;
        const n = (counts.get(key) || 0) + 1;
        counts.set(key, n);
        add(`compose-default:${key}:${n}`, "token", def, `${rel}:${i + 1}`);
      }
    }
  }
}

function main() {
  fs.mkdirSync(TMP_DIR, { recursive: true });
  try {
    fs.chmodSync(TMP_DIR, 0o700);
  } catch {
    /* windows may ignore */
  }

  const existing = loadExistingKnown();
  for (const [id, entry] of Object.entries(existing.values || {})) {
    if (entry?.value) {
      add(id, entry.kind || "token", entry.value, "prior-known-values");
    }
  }

  captureFixedSources();
  captureEnvExamples();
  captureCiLiterals();
  captureComposeDefaults();

  const salt = loadOrCreateSalt();
  const valuesOut = { version: 1, values: {} };
  const entries = [];
  const summary = [];

  for (const { id, kind, value, sources } of captured.values()) {
    valuesOut.values[id] = {
      kind,
      value,
      len: value.length,
      sources,
    };
    entries.push({
      id,
      kind,
      len: value.length,
      sha256: sha256Salted(salt, value),
    });
    summary.push({
      id,
      kind,
      len: value.length,
      sources: sources.length,
    });

    if (id === "kiosk-pin") {
      fs.writeFileSync(KIOSK_HASH_PATH, pbkdf2PinHash(value) + "\n", {
        encoding: "utf8",
        mode: 0o600,
      });
    }
  }

  entries.sort((a, b) => a.id.localeCompare(b.id));
  summary.sort((a, b) => a.id.localeCompare(b.id));

  fs.writeFileSync(KNOWN_PATH, JSON.stringify(valuesOut, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
  });
  try {
    fs.chmodSync(KNOWN_PATH, 0o600);
  } catch {
    /* windows */
  }

  fs.writeFileSync(
    FP_PATH,
    JSON.stringify({ version: 1, salt, entries }, null, 2) + "\n",
    "utf8",
  );

  console.log(`captured ${summary.length} ids (values not printed)`);
  for (const s of summary) {
    console.log(
      `  id=${s.id} kind=${s.kind} len=${s.len} sources=${s.sources}`,
    );
  }
  console.log(`fingerprints -> ${path.relative(ROOT, FP_PATH)}`);
  console.log(`known values -> ${path.relative(ROOT, KNOWN_PATH)} (gitignored)`);
  if (fs.existsSync(KIOSK_HASH_PATH)) {
    console.log(
      `kiosk pin hash -> ${path.relative(ROOT, KIOSK_HASH_PATH)} (gitignored)`,
    );
  }

  const expected = [
    "mgmt-default",
    "staff-pin-default-4",
    "staff-pin-default-6",
    "lab-demo-owner-password",
    "lab-demo-cashier-pin",
    "lab-demo-waiter-pin",
    "kiosk-pin",
    "bank-demo-password",
    "bank-dbo-demo-api-key",
  ];
  for (const id of expected) {
    if (!captured.has(id)) {
      console.log(`MISSING id=${id}`);
    }
  }
}

main();
