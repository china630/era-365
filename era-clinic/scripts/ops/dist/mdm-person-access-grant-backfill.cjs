var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// scripts/ops/mdm-grant-backfill-container-modules.ts
var import_node_module = require("node:module");
var import_node_module2 = __toESM(require("node:module"));
var import_node_fs = require("node:fs");
var import_node_path = require("node:path");
var import_node_url = require("node:url");
var import_node_module3 = require("node:module");
var CONTAINER_KIT_PKG = "/packages/satellite-kit/package.json";
function thisModuleFilename() {
  if (typeof __filename !== "undefined") return __filename;
  throw new Error("installBackfillContainerModuleLayout must run from the CJS backfill bundle");
}
function defaultKitPackageJson() {
  if ((0, import_node_fs.existsSync)(CONTAINER_KIT_PKG)) return CONTAINER_KIT_PKG;
  return (0, import_node_path.resolve)((0, import_node_path.dirname)(thisModuleFilename()), "../../../../packages/satellite-kit/package.json");
}
function loadPgExports(kitPackageJson) {
  const kitRequire = (0, import_node_module.createRequire)(kitPackageJson);
  const parentRequire = (0, import_node_module.createRequire)(thisModuleFilename());
  try {
    const pgPath = parentRequire.resolve("pg");
    return { pgPath, exports: parentRequire(pgPath) };
  } catch {
    const pgPath = kitRequire.resolve("pg");
    return { pgPath, exports: kitRequire("pg") };
  }
}
var installed = false;
function installBackfillContainerModuleLayout(kitPackageJson = process.env.ERA_BACKFILL_KIT_PACKAGE_JSON?.trim() || defaultKitPackageJson()) {
  if (installed) return;
  installed = true;
  process.env.ERA_BACKFILL_KIT_PACKAGE_JSON = kitPackageJson;
  const { pgPath, exports: pgExports } = loadPgExports(kitPackageJson);
  require.cache[pgPath] = {
    id: pgPath,
    filename: pgPath,
    loaded: true,
    exports: pgExports,
    children: [],
    paths: []
  };
  const moduleWithResolve = import_node_module2.default;
  const origResolve = moduleWithResolve._resolveFilename;
  const kitRequire = (0, import_node_module.createRequire)(kitPackageJson);
  moduleWithResolve._resolveFilename = function resolveFilename(request, parent, isMain, options) {
    if (request === "pg") {
      try {
        return origResolve.call(this, request, parent, isMain, options);
      } catch {
        return kitRequire.resolve("pg");
      }
    }
    return origResolve.call(this, request, parent, isMain, options);
  };
  const hookSource = `export async function resolve(specifier, context, nextResolve) {
  if (specifier !== "pg") return nextResolve(specifier, context);
  try {
    return await nextResolve(specifier, context);
  } catch {
    const { createRequire } = await import("node:module");
    const { pathToFileURL } = await import("node:url");
    const kitRequire = createRequire(${JSON.stringify(kitPackageJson)});
    const url = pathToFileURL(kitRequire.resolve("pg")).href;
    return { url, shortCircuit: true, format: "commonjs" };
  }
}`;
  (0, import_node_module3.register)(
    `data:text/javascript,${encodeURIComponent(hookSource)}`,
    (0, import_node_url.pathToFileURL)(thisModuleFilename()).href
  );
}

// scripts/ops/mdm-grant-backfill.clinic.bundle.ts
var import_client = require("@prisma/client");

// packages/satellite-kit/src/secrets/catalog.ts
var MANAGED_SECRET_NAMES = [
  "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN",
  "MDM_INTERNAL_SERVICE_TOKEN",
  "SATELLITE_BRIDGE_SECRET",
  "PII_ENCRYPTION_KEY",
  "PII_BLIND_INDEX_KEY",
  "AUDIT_HASH_SECRET",
  "PAYROLL_EXPORT_SIGN_SECRET",
  "BANK_DBO_OTP_PEPPER",
  "FINANCE_INTERNAL_SERVICE_TOKEN",
  "ERA_JWT_SECRET",
  "AUTH_JWT_SECRET",
  "BANK_DBO_JWT_SECRET",
  "CONTROL_PLANE_SERVICE_TOKEN",
  "SATELLITE_EVENT_SERVICE_TOKEN",
  "DATA_HUB_SERVICE_TOKEN",
  "BANK_CORE_SERVICE_TOKEN",
  "CLINIC_BRIDGE_SECRET",
  "POS_BRIDGE_SECRET",
  "FNB_POS_WEBHOOK_SECRET",
  "ERA_GUEST_QR_SECRET",
  "HOTEL_SECRET_BOX_KEY"
];
var ROTATION_WINDOW_MS = 15 * 60 * 1e3;
function isManagedSecretName(name) {
  return MANAGED_SECRET_NAMES.includes(name);
}

// packages/satellite-kit/src/secrets/envelope.ts
var import_node_crypto = require("node:crypto");
var import_node_fs2 = require("node:fs");
var VERSION = "v1";
var HKDF_SALT = Buffer.from("era-secrets-hkdf-v1", "utf8");
var HKDF_INFO = Buffer.from("era-managed-secret-v1", "utf8");
var ManagedSecretCryptoError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "ManagedSecretCryptoError";
  }
};
function masterKeyBytes(raw) {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new ManagedSecretCryptoError("ERA_SECRETS_MASTER_KEY is empty");
  }
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }
  const b64 = Buffer.from(trimmed, "base64");
  if (b64.length === 32 && !trimmed.includes(".") && trimmed.length >= 43) {
    return b64;
  }
  if (Buffer.byteLength(trimmed, "utf8") < 32) {
    throw new ManagedSecretCryptoError("ERA_SECRETS_MASTER_KEY is too short");
  }
  return Buffer.from((0, import_node_crypto.hkdfSync)("sha256", Buffer.from(trimmed, "utf8"), HKDF_SALT, HKDF_INFO, 32));
}
function readMasterKeyMaterial(env = process.env) {
  const file = env.ERA_SECRETS_MASTER_KEY_FILE?.trim();
  if (file) {
    return (0, import_node_fs2.readFileSync)(file, "utf8").trim();
  }
  return env.ERA_SECRETS_MASTER_KEY?.trim() ?? "";
}
function loadMasterKey(env = process.env) {
  const raw = readMasterKeyMaterial(env);
  if (!raw) {
    throw new ManagedSecretCryptoError("ERA_SECRETS_MASTER_KEY is required");
  }
  return masterKeyBytes(raw);
}
function decryptManagedSecret(payload, name, key) {
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new ManagedSecretCryptoError(`ciphertext for ${name} is not an envelope`);
  }
  const iv = Buffer.from(parts[1], "base64url");
  const ct = Buffer.from(parts[2], "base64url");
  const tag = Buffer.from(parts[3], "base64url");
  if (iv.length !== 12 || tag.length !== 16) {
    throw new ManagedSecretCryptoError(`ciphertext for ${name} is not an envelope`);
  }
  try {
    const decipher = (0, import_node_crypto.createDecipheriv)("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(name, "utf8"));
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ct), decipher.final()]);
    return plain.toString("utf8");
  } catch {
    throw new ManagedSecretCryptoError(`ERA_SECRETS_MASTER_KEY cannot decrypt ${name}`);
  }
}

// packages/satellite-kit/src/secrets/read.ts
var STATE_KEY = Symbol.for("era.managedSecrets");
var globalState = globalThis;
if (!globalState[STATE_KEY]) {
  globalState[STATE_KEY] = { snapshot: /* @__PURE__ */ new Map(), at: 0, cache: /* @__PURE__ */ new Map() };
}
var state = globalState[STATE_KEY];
var snapshot = state.snapshot;
function replaceManagedSecretsSnapshot(entries, now = Date.now()) {
  snapshot.clear();
  const published = /* @__PURE__ */ new Set();
  for (const [name, entry] of entries) {
    snapshot.set(name, entry);
    if (entry.value) {
      process.env[name] = entry.value;
      published.add(name);
    }
  }
  if (isProductionNodeEnv()) {
    for (const name of MANAGED_SECRET_NAMES) {
      if (!published.has(name)) delete process.env[name];
    }
  }
  state.at = now;
}
function dropManagedEnvInProduction(env = process.env) {
  if (!isProductionNodeEnv(env)) return;
  for (const name of MANAGED_SECRET_NAMES) delete env[name];
}
function isProductionNodeEnv(env = process.env) {
  return (env.NODE_ENV ?? "").trim().toLowerCase() === "production";
}
function envValue(name, env) {
  return env[name]?.trim() ?? "";
}
function configValue(name, config) {
  if (!config) return "";
  const raw = config.get(name);
  return typeof raw === "string" ? raw.trim() : "";
}
function envOrConfig(name, env, config) {
  if (isManagedSecretName(name) && isProductionNodeEnv(env)) return "";
  return envValue(name, env) || configValue(name, config);
}
function getSecret(name, env = process.env, config) {
  if (isManagedSecretName(name)) {
    const row = snapshot.get(name);
    if (row?.value) return row.value;
  }
  const fromEnv = envOrConfig(name, env, config);
  if (fromEnv) return fromEnv;
  if (isProductionNodeEnv(env)) {
    throw new Error(`${name} is required in production`);
  }
  return "";
}
function secretSource(name, env = process.env, config) {
  if (isManagedSecretName(name) && snapshot.get(name)?.value) return "db";
  if (envOrConfig(name, env, config)) return "env";
  return "missing";
}
var secretCache = state.cache;

// packages/satellite-kit/src/secrets/store.ts
var storeOverride = null;
var refreshInFlight = null;
var refreshTimer = null;
var missingTableWarned = false;
var bootInFlight = null;
var bootReady = false;
var MANAGED_SECRETS_BOOT_DEADLINE_MS = 75e3;
function secretsDatabaseUrl(env = process.env) {
  const raw = env.DATABASE_URL?.trim();
  if (!raw) return null;
  const dbName = env.ORCHESTRATOR_DB?.trim() || "era_orchestrator";
  const q = raw.indexOf("?");
  const base = q === -1 ? raw : raw.slice(0, q);
  const query = q === -1 ? "" : raw.slice(q);
  const slash = base.lastIndexOf("/");
  if (slash <= "postgresql://".length) return raw;
  return `${base.slice(0, slash + 1)}${dbName}${query}`;
}
function secretsDatabaseName(env = process.env) {
  const url = secretsDatabaseUrl(env);
  if (!url) return "unset";
  try {
    const name = new URL(url).pathname.replace(/^\//, "").trim();
    return name || "unset";
  } catch {
    return "unparsed";
  }
}
function formatManagedSecretsBootFailure(err, env = process.env) {
  const code = typeof err === "object" && err !== null && "code" in err && err.code != null ? String(err.code) : "none";
  const raw = err instanceof Error ? err.message : "unknown error";
  return `code=${code} db=${secretsDatabaseName(env)} ${redactBootDetail(raw)}`;
}
function redactBootDetail(raw) {
  const redacted = raw.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://redacted").replace(/\b[0-9a-f]{32,}\b/gi, "[redacted]").replace(/\b[A-Za-z0-9_-]{40,}\b/g, "[redacted]");
  if (redacted.length > 180 || /[\r\n]/.test(redacted)) return "details withheld";
  return redacted;
}
function snapshotHasDbValue() {
  return MANAGED_SECRET_NAMES.some((name) => secretSource(name) === "db");
}
var pool = null;
var poolUrl = null;
async function pgStore() {
  const url = secretsDatabaseUrl();
  if (!url) {
    throw new ManagedSecretCryptoError("DATABASE_URL is required to read managed secrets");
  }
  if (!pool || poolUrl !== url) {
    if (pool) {
      await pool.end().catch(() => void 0);
    }
    const imported = await import("pg");
    const Pool = imported.Pool ?? imported.default?.Pool;
    if (!Pool) throw new Error("pg.Pool is unavailable");
    pool = new Pool({ connectionString: url, max: 2 });
    poolUrl = url;
  }
  const active = pool;
  return {
    async list() {
      const result = await active.query(
        `SELECT name, ciphertext, previous_ciphertext, previous_valid_until, rotated_at
         FROM era_managed_secrets`
      );
      return result.rows.map(rowFromDb);
    },
    async upsert(row) {
      await active.query(
        `INSERT INTO era_managed_secrets
           (name, ciphertext, previous_ciphertext, previous_valid_until, rotated_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, NOW())
         ON CONFLICT (name) DO UPDATE SET
           ciphertext = EXCLUDED.ciphertext,
           previous_ciphertext = EXCLUDED.previous_ciphertext,
           previous_valid_until = EXCLUDED.previous_valid_until,
           rotated_at = EXCLUDED.rotated_at,
           updated_at = NOW()`,
        [
          row.name,
          row.ciphertext,
          row.previousCiphertext,
          row.previousValidUntil,
          row.rotatedAt
        ]
      );
    }
  };
}
function rowFromDb(row) {
  return {
    name: String(row.name),
    ciphertext: String(row.ciphertext),
    previousCiphertext: row.previous_ciphertext == null ? null : String(row.previous_ciphertext),
    previousValidUntil: row.previous_valid_until == null ? null : new Date(String(row.previous_valid_until)),
    rotatedAt: new Date(String(row.rotated_at))
  };
}
function isMissingTable(err) {
  return typeof err === "object" && err !== null && "code" in err && err.code === "42P01";
}
async function activeStore() {
  if (storeOverride) return storeOverride;
  return pgStore();
}
async function refreshManagedSecrets() {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = refreshOnce().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}
async function refreshOnce() {
  let key;
  try {
    key = loadMasterKey();
  } catch (err) {
    dropManagedEnvInProduction();
    if (isProductionNodeEnv()) throw err;
    return;
  }
  let rows;
  try {
    rows = await (await activeStore()).list();
  } catch (err) {
    if (isMissingTable(err)) {
      dropManagedEnvInProduction();
      if (!missingTableWarned) {
        missingTableWarned = true;
        console.warn(
          "[managed-secrets] table era_managed_secrets is missing; production fails closed, other environments use env"
        );
      }
      if (isProductionNodeEnv()) throw err;
      return;
    }
    throw err;
  }
  const next = /* @__PURE__ */ new Map();
  for (const row of rows) {
    if (!isManagedSecretName(row.name)) continue;
    let value = "";
    try {
      value = decryptManagedSecret(row.ciphertext, row.name, key);
    } catch (err) {
      const message = err instanceof Error ? err.message : `cannot decrypt ${row.name}`;
      if (message.startsWith("ERA_SECRETS_MASTER_KEY") || message.startsWith("ciphertext for ")) {
        console.warn(`[managed-secrets] ${message}`);
      } else {
        console.warn(`[managed-secrets] cannot decrypt ${row.name}`);
      }
      continue;
    }
    let previous = null;
    if (row.previousCiphertext) {
      try {
        previous = decryptManagedSecret(row.previousCiphertext, row.name, key);
      } catch {
        previous = null;
      }
    }
    next.set(row.name, {
      value,
      previous,
      previousValidUntilMs: row.previousValidUntil ? row.previousValidUntil.getTime() : null,
      rotatedAt: row.rotatedAt.toISOString()
    });
  }
  replaceManagedSecretsSnapshot(next);
}
function startManagedSecretsRefresh(intervalMs = 1e4) {
  if (refreshTimer) return;
  refreshTimer = setInterval(() => {
    void refreshManagedSecrets().catch((err) => {
      console.warn(`[managed-secrets] refresh failed: ${formatManagedSecretsBootFailure(err)}`);
    });
  }, intervalMs);
  refreshTimer.unref?.();
}
function defaultBootSleep(ms) {
  return new Promise((resolve2) => {
    const timer = setTimeout(resolve2, ms);
    timer.unref?.();
  });
}
function bootManagedSecrets(opts) {
  if (!opts && bootReady) {
    startManagedSecretsRefresh();
    return Promise.resolve();
  }
  if (!opts && bootInFlight) return bootInFlight;
  const tracked = runBoot(opts).then(() => {
    bootReady = true;
  });
  const finished = tracked.finally(() => {
    if (bootInFlight === finished) bootInFlight = null;
  });
  if (!opts) bootInFlight = finished;
  return finished;
}
async function runBoot(opts) {
  const intervalMs = opts?.intervalMs ?? 1e4;
  startManagedSecretsRefresh(intervalMs);
  const now = opts?.now ?? Date.now;
  const sleep = opts?.sleep ?? defaultBootSleep;
  const deadlineMs = opts?.deadlineMs ?? MANAGED_SECRETS_BOOT_DEADLINE_MS;
  const started = now();
  const production = isProductionNodeEnv();
  let attempt = 0;
  let last = "unknown";
  while (true) {
    attempt += 1;
    try {
      await refreshManagedSecrets();
      if (!production || snapshotHasDbValue()) return;
      last = `code=none db=${secretsDatabaseName()} snapshot empty`;
    } catch (err) {
      last = formatManagedSecretsBootFailure(err);
    }
    console.warn(`[managed-secrets] boot refresh attempt ${attempt} failed: ${last}`);
    if (!production) return;
    const delay = Math.min(8e3, 500 * 2 ** Math.min(attempt - 1, 4));
    if (now() + delay > started + deadlineMs) {
      throw new Error(`[managed-secrets] boot refresh failed after ${attempt} attempts: ${last}`);
    }
    await sleep(delay);
  }
}

// packages/satellite-kit/src/tenancy/compose-hostname.ts
var COMPOSE_HOSTNAME_PORTS = {
  orchestrator: "4000",
  "finance-core": "4100",
  "finance-web": "3100",
  "data-hub": "4200",
  postgres: "5432",
  redis: "6379"
};
function dockerEnvFilePresent() {
  if (typeof window !== "undefined") return false;
  try {
    const req = Function(
      "return typeof require !== 'undefined' ? require : undefined"
    )();
    if (!req) return false;
    return Boolean(req("fs").existsSync("/.dockerenv"));
  } catch {
    return false;
  }
}
function isRunningInsideDocker() {
  const flag = process.env.ERA_IN_DOCKER?.trim();
  if (flag === "1" || flag === "true") return true;
  if (flag === "0" || flag === "false") return false;
  return dockerEnvFilePresent();
}
function rewriteComposeHostnameForHost(url) {
  const trimmed = url.trim().replace(/\/$/, "");
  if (!trimmed) return trimmed;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }
  const mappedPort = COMPOSE_HOSTNAME_PORTS[parsed.hostname];
  if (!mappedPort) return trimmed;
  if (isRunningInsideDocker()) return trimmed;
  parsed.hostname = "127.0.0.1";
  if (!parsed.port) parsed.port = mappedPort;
  return parsed.origin.replace(/\/$/, "");
}
function isPublicOrchestratorUrl(url) {
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === "https:") return true;
    const host = parsed.hostname.toLowerCase();
    return host.endsWith("era-365.online") || host === "localhost" || host === "127.0.0.1";
  } catch {
    return false;
  }
}
function preferInClusterOrchestratorUrl(url) {
  const rewritten = rewriteComposeHostnameForHost(url);
  if (!isRunningInsideDocker()) return rewritten;
  if (isPublicOrchestratorUrl(rewritten)) return "http://orchestrator:4000";
  return rewritten;
}

// packages/satellite-kit/src/tenancy/folklore-s2s-token.ts
var FOLKLORE_DIGESTS = /* @__PURE__ */ new Set([
  "8e883cdfecc9ae93118a08a45984eb36e160c5f5899fc16cc675cc1930abf012",
  "69fb890786c76e17a678232189db08d9bf093ccd363f864ec3cbba2b3e08e4e4"
]);
function sha256Hex(message) {
  const bytes = new TextEncoder().encode(message);
  const K = new Uint32Array([
    1116352408,
    1899447441,
    3049323471,
    3921009573,
    961987163,
    1508970993,
    2453635748,
    2870763221,
    3624381080,
    310598401,
    607225278,
    1426881987,
    1925078388,
    2162078206,
    2614888103,
    3248222580,
    3835390401,
    4022224774,
    264347078,
    604807628,
    770255983,
    1249150122,
    1555081692,
    1996064986,
    2554220882,
    2821834349,
    2952996808,
    3210313671,
    3336571891,
    3584528711,
    113926993,
    338241895,
    666307205,
    773529912,
    1294757372,
    1396182291,
    1695183700,
    1986661051,
    2177026350,
    2456956037,
    2730485921,
    2820302411,
    3259730800,
    3345764771,
    3516065817,
    3600352804,
    4094571909,
    275423344,
    430227734,
    506948616,
    659060556,
    883997877,
    958139571,
    1322822218,
    1537002063,
    1747873779,
    1955562222,
    2024104815,
    2227730452,
    2361852424,
    2428436474,
    2756734187,
    3204031479,
    3329325298
  ]);
  const rotr = (n, x) => x >>> n | x << 32 - n;
  const l = bytes.length;
  const bitLenHi = Math.floor(l * 8 / 4294967296);
  const bitLenLo = l * 8 >>> 0;
  const withPad = new Uint8Array(l + 9 + 63 & ~63);
  withPad.set(bytes);
  withPad[l] = 128;
  const dv = new DataView(withPad.buffer);
  dv.setUint32(withPad.length - 8, bitLenHi);
  dv.setUint32(withPad.length - 4, bitLenLo);
  let h0 = 1779033703, h1 = 3144134277, h2 = 1013904242, h3 = 2773480762, h4 = 1359893119, h5 = 2600822924, h6 = 528734635, h7 = 1541459225;
  const w = new Uint32Array(64);
  for (let i = 0; i < withPad.length; i += 64) {
    for (let j = 0; j < 16; j++) w[j] = dv.getUint32(i + j * 4);
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(7, w[j - 15]) ^ rotr(18, w[j - 15]) ^ w[j - 15] >>> 3;
      const s1 = rotr(17, w[j - 2]) ^ rotr(19, w[j - 2]) ^ w[j - 2] >>> 10;
      w[j] = w[j - 16] + s0 + w[j - 7] + s1 >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let j = 0; j < 64; j++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = e & f ^ ~e & g;
      const t1 = h + S1 + ch + K[j] + w[j] >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = a & b ^ a & c ^ b & c;
      const t2 = S0 + maj >>> 0;
      h = g;
      g = f;
      f = e;
      e = d + t1 >>> 0;
      d = c;
      c = b;
      b = a;
      a = t1 + t2 >>> 0;
    }
    h0 = h0 + a >>> 0;
    h1 = h1 + b >>> 0;
    h2 = h2 + c >>> 0;
    h3 = h3 + d >>> 0;
    h4 = h4 + e >>> 0;
    h5 = h5 + f >>> 0;
    h6 = h6 + g >>> 0;
    h7 = h7 + h >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, "0")).join("");
}
function isFolkloreS2sToken(token) {
  const t = typeof token === "string" ? token.trim() : "";
  if (!t) return true;
  if (FOLKLORE_DIGESTS.has(sha256Hex(t))) return true;
  if (t.toLowerCase().replace(/_/g, "-").startsWith("change-me")) return true;
  return false;
}

// packages/satellite-kit/src/tenancy/runtime-config-memory.ts
var runtimeConfig = {};
function getRuntimeConfigMemory() {
  return runtimeConfig;
}

// packages/satellite-kit/src/tenancy/organization-id-guard.ts
function isProductionNodeEnv2() {
  return process.env.NODE_ENV === "production";
}

// packages/satellite-kit/src/tenancy/install-s2s-env.ts
var INSTALL_TOKEN_ENV_KEYS = [
  "SATELLITE_EVENT_SERVICE_TOKEN",
  "ORCHESTRATOR_INTERNAL_SERVICE_TOKEN",
  "CONTROL_PLANE_SERVICE_TOKEN"
];
var installSatelliteEventToken = snapshotEnvToken();
function snapshotEnvToken() {
  const keys = isProductionNodeEnv2() ? ["SATELLITE_EVENT_SERVICE_TOKEN"] : INSTALL_TOKEN_ENV_KEYS;
  for (const key of keys) {
    const v = process.env[key]?.trim();
    if (v && !isFolkloreS2sToken(v)) return v;
  }
  for (const key of keys) {
    const v = process.env[key]?.trim();
    if (v) return v;
  }
  return "";
}
function getInstallSatelliteEventToken() {
  return installSatelliteEventToken;
}

// packages/satellite-kit/src/tenancy/resolve-orchestrator-url.ts
function readManagedEnvSecret(name) {
  try {
    return getSecret(name).trim();
  } catch {
    return "";
  }
}
function resolveOrchestratorBaseUrl(opts) {
  const fromMem = getRuntimeConfigMemory().orchestratorEventUrl?.trim();
  if (fromMem) {
    return preferInClusterOrchestratorUrl(fromMem);
  }
  const fromEnv = process.env.ORCHESTRATOR_EVENT_URL?.trim() || process.env.ORCHESTRATOR_URL?.trim() || process.env.CONTROL_PLANE_URL?.trim() || "";
  if (fromEnv) {
    return preferInClusterOrchestratorUrl(fromEnv);
  }
  const fallback = (opts?.fallback ?? "http://127.0.0.1:4000").replace(/\/$/, "");
  return preferInClusterOrchestratorUrl(fallback);
}
function firstNonFolkloreToken(candidates) {
  for (const c of candidates) {
    const t = typeof c === "string" ? c.trim() : "";
    if (t && !isFolkloreS2sToken(t)) return t;
  }
  for (const c of candidates) {
    const t = typeof c === "string" ? c.trim() : "";
    if (t) return t;
  }
  return "";
}
function assertProductionToken(name, token) {
  if (!token || isFolkloreS2sToken(token)) {
    throw new Error(
      `${name} is required in production and must not be a placeholder`
    );
  }
  return token;
}
function resolveSatelliteEventServiceToken() {
  const memory = getRuntimeConfigMemory().satelliteEventServiceToken;
  const install = getInstallSatelliteEventToken();
  const own = readManagedEnvSecret("SATELLITE_EVENT_SERVICE_TOKEN");
  if (isProductionNodeEnv2()) {
    return assertProductionToken(
      "SATELLITE_EVENT_SERVICE_TOKEN",
      firstNonFolkloreToken([memory, install, own])
    );
  }
  return firstNonFolkloreToken([
    memory,
    install,
    own,
    readManagedEnvSecret("ORCHESTRATOR_INTERNAL_SERVICE_TOKEN"),
    readManagedEnvSecret("CONTROL_PLANE_SERVICE_TOKEN")
  ]);
}
function resolveMdmInternalServiceToken() {
  const own = readManagedEnvSecret("MDM_INTERNAL_SERVICE_TOKEN");
  if (isProductionNodeEnv2()) {
    return assertProductionToken("MDM_INTERNAL_SERVICE_TOKEN", own);
  }
  if (own && !isFolkloreS2sToken(own)) return own;
  return readManagedEnvSecret("ORCHESTRATOR_INTERNAL_SERVICE_TOKEN") || readManagedEnvSecret("CONTROL_PLANE_SERVICE_TOKEN").trim() || resolveSatelliteEventServiceToken() || own;
}

// scripts/ops/mdm-grant-backfill-lib.ts
async function initMdmBackfillRuntime(bootOpts) {
  await bootManagedSecrets({
    deadlineMs: 75e3,
    intervalMs: 2e3,
    ...bootOpts
  });
  const mdmToken = resolveMdmInternalServiceToken();
  if (!mdmToken?.trim()) {
    throw new Error("MDM_INTERNAL_SERVICE_TOKEN unavailable from managed secrets");
  }
  return {
    mdmToken,
    orchestratorBaseUrl: resolveOrchestratorBaseUrl().replace(/\/$/, "")
  };
}
function requireLocalBackfillOrganizationIds(ids) {
  const unique = [...new Set(ids.map((s) => s.trim()).filter(Boolean))];
  if (!unique.length) {
    throw new Error(
      "No organizationId values from local MDM-linked rows (DISTINCT query returned zero)"
    );
  }
  return unique;
}
function mdmHeaders(token) {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
    "x-service-token": token
  };
}
function normalizeRow(row) {
  const organizationId = row.organizationId?.trim();
  const globalPersonId = row.globalPersonId?.trim();
  if (!organizationId || !globalPersonId) return null;
  return { ...row, organizationId, globalPersonId };
}
async function planMdmPersonAccessGrantBackfill(rows, runtime) {
  const missing = [];
  let alreadyGranted = 0;
  let skippedInvalid = 0;
  const errors = [];
  const base = runtime.orchestratorBaseUrl;
  for (const raw of rows) {
    const row = normalizeRow(raw);
    if (!row) {
      skippedInvalid += 1;
      continue;
    }
    try {
      const q = `?organizationId=${encodeURIComponent(row.organizationId)}`;
      const res = await fetch(
        `${base}/internal/v1/mdm/persons/${encodeURIComponent(row.globalPersonId)}/ops-profile${q}`,
        {
          headers: mdmHeaders(runtime.mdmToken),
          signal: AbortSignal.timeout(15e3)
        }
      );
      if (!res.ok) {
        errors.push({ row, message: `ops-profile HTTP ${res.status}` });
        continue;
      }
      const profile = await res.json();
      if (profile.accessDenied) missing.push(row);
      else alreadyGranted += 1;
    } catch (err) {
      errors.push({
        row,
        message: err instanceof Error ? err.message : "ops-profile failed"
      });
    }
  }
  return { missing, alreadyGranted, skippedInvalid, errors };
}
async function applyMdmPersonAccessGrantBackfill(rows, runtime) {
  const base = runtime.orchestratorBaseUrl;
  let applied = 0;
  let failed = 0;
  for (const raw of rows) {
    const row = normalizeRow(raw);
    if (!row) {
      failed += 1;
      continue;
    }
    try {
      const res = await fetch(
        `${base}/internal/v1/mdm/persons/${encodeURIComponent(row.globalPersonId)}/access-grant`,
        {
          method: "POST",
          headers: mdmHeaders(runtime.mdmToken),
          body: JSON.stringify({ organizationId: row.organizationId }),
          signal: AbortSignal.timeout(15e3)
        }
      );
      if (res.ok) applied += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { applied, failed };
}

// scripts/ops/mdm-grant-backfill-cli.ts
function beginBackfillProcessGuard() {
  process.exitCode = 1;
  const timer = setInterval(() => {
  }, 12e4);
  return {
    release() {
      clearInterval(timer);
    }
  };
}
function backfillBootOptions() {
  return {
    deadlineMs: 75e3,
    intervalMs: 2e3,
    sleep: (ms) => new Promise((resolveSleep) => {
      setTimeout(resolveSleep, ms);
    })
  };
}
async function runManagedSecretsProbe() {
  const guard = beginBackfillProcessGuard();
  try {
    await initMdmBackfillRuntime(backfillBootOptions());
    process.exitCode = 0;
    console.log("probe_ok managed_secrets=1");
  } finally {
    guard.release();
  }
}

// scripts/ops/mdm-grant-backfill.clinic.bundle.ts
installBackfillContainerModuleLayout();
var apply = process.argv.includes("--apply");
var verifyComplete = process.argv.includes("--verify-complete");
if (process.argv.includes("--probe-managed-secrets")) {
  void runManagedSecretsProbe().then(() => process.exit(process.exitCode ?? 1)).catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else {
  main().then(() => process.exit(process.exitCode ?? 1)).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
async function discoverLocalOrganizationIds(prisma) {
  const rows = await prisma.$queryRaw`
    SELECT DISTINCT "organizationId" AS "organizationId"
    FROM "PatientRef"
    WHERE "globalPersonId" IS NOT NULL
  `;
  return rows.map((r) => r.organizationId).filter(Boolean);
}
async function rowsForOrg(prisma, organizationId) {
  const patients = await prisma.patientRef.findMany({
    where: { organizationId, globalPersonId: { not: null } },
    select: { id: true, organizationId: true, globalPersonId: true }
  });
  return patients.filter((p) => p.globalPersonId?.trim()).map((p) => ({
    organizationId: p.organizationId,
    globalPersonId: p.globalPersonId.trim(),
    localRef: `patientRef:${p.id}`
  }));
}
async function main() {
  const guard = beginBackfillProcessGuard();
  const prisma = new import_client.PrismaClient({ log: ["error"] });
  try {
    const runtime = await initMdmBackfillRuntime(backfillBootOptions());
    const orgs = requireLocalBackfillOrganizationIds(await discoverLocalOrganizationIds(prisma));
    let totalMissing = 0;
    let totalGranted = 0;
    let totalErrors = 0;
    let totalApplyFailed = 0;
    for (const organizationId of orgs) {
      const rows = await rowsForOrg(prisma, organizationId);
      const plan = await planMdmPersonAccessGrantBackfill(rows, runtime);
      totalGranted += plan.alreadyGranted;
      totalMissing += plan.missing.length;
      totalErrors += plan.errors.length;
      console.log(
        `[${organizationId}] linked=${plan.alreadyGranted + plan.missing.length} granted=${plan.alreadyGranted} missing_grant=${plan.missing.length} skipped=${plan.skippedInvalid} errors=${plan.errors.length}`
      );
      if (plan.errors.length) {
        console.warn(`[${organizationId}] sample error:`, plan.errors[0]?.message);
      }
      if (apply && plan.missing.length) {
        const result = await applyMdmPersonAccessGrantBackfill(plan.missing, runtime);
        console.log(`[${organizationId}] applied=${result.applied} failed=${result.failed}`);
        totalApplyFailed += result.failed;
      }
    }
    console.log(
      `Done dryRun=${!apply} orgs=${orgs.length} total_missing_grant=${totalMissing} already_granted=${totalGranted} errors=${totalErrors} apply_failed=${totalApplyFailed}`
    );
    if (totalErrors > 0 || totalApplyFailed > 0) process.exitCode = 1;
    else if (verifyComplete && totalMissing > 0) process.exitCode = 1;
    else process.exitCode = 0;
    if (!apply && totalMissing > 0) {
      console.log("Re-run with --apply after review.");
    }
  } catch (err) {
    process.exitCode = 1;
    throw err;
  } finally {
    await prisma.$disconnect();
    guard.release();
  }
}
//# sourceMappingURL=mdm-person-access-grant-backfill.cjs.map
