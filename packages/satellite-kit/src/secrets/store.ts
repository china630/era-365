import { randomBytes } from "node:crypto";
import {
  DATA_AT_REST_NAMES,
  KEYRING_ROTATION_NAMES,
  MANAGED_SECRET_NAMES,
  ROTATION_WINDOW_MS,
  isManagedSecretName,
  type ManagedSecretName,
} from "./catalog";
import {
  decryptManagedSecret,
  encryptManagedSecret,
  loadMasterKey,
  ManagedSecretCryptoError,
} from "./envelope";
import {
  acceptedSecretValues,
  cachedSecret,
  dropManagedEnvInProduction,
  getSecret,
  invalidateManagedSecretsSnapshot,
  isProductionNodeEnv,
  managedSecretsSnapshotAgeMs,
  replaceManagedSecretsSnapshot,
  resetManagedSecretsForTests,
  secretRotatedAt,
  secretRotationMode,
  secretSource,
  type ManagedSecretSnapshotEntry,
} from "./read";

export { cachedSecret, getSecret };

export type SecretRow = {
  name: string;
  ciphertext: string;
  previousCiphertext: string | null;
  previousValidUntil: Date | null;
  rotatedAt: Date;
};

export type SecretStore = {
  list(): Promise<SecretRow[]>;
  upsert(row: SecretRow): Promise<void>;
};

export class SecretRotationLockedError extends Error {
  readonly name = "SecretRotationLockedError";
  constructor(secretName: string) {
    super(`${secretName} rotates through the keyring`);
  }
}

let storeOverride: SecretStore | null = null;
let refreshInFlight: Promise<void> | null = null;
let refreshTimer: ReturnType<typeof setInterval> | null = null;
let missingTableWarned = false;
let bootInFlight: Promise<void> | null = null;
let bootReady = false;

/** Production boot waits this long for Postgres before fail-closed. */
export const MANAGED_SECRETS_BOOT_DEADLINE_MS = 75_000;

export function setSecretStoreForTests(store: SecretStore | null): void {
  storeOverride = store;
  bootReady = false;
  bootInFlight = null;
  resetManagedSecretsForTests();
}

export function secretsDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string | null {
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

/** Database name only. Never the user, password, host, or full URL. */
export function secretsDatabaseName(env: NodeJS.ProcessEnv = process.env): string {
  const url = secretsDatabaseUrl(env);
  if (!url) return "unset";
  try {
    const name = new URL(url).pathname.replace(/^\//, "").trim();
    return name || "unset";
  } catch {
    return "unparsed";
  }
}

export function formatManagedSecretsBootFailure(
  err: unknown,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const code =
    typeof err === "object" && err !== null && "code" in err && (err as { code?: unknown }).code != null
      ? String((err as { code: unknown }).code)
      : "none";
  const raw = err instanceof Error ? err.message : "unknown error";
  return `code=${code} db=${secretsDatabaseName(env)} ${redactBootDetail(raw)}`;
}

function redactBootDetail(raw: string): string {
  const redacted = raw
    .replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://redacted")
    .replace(/\b[0-9a-f]{32,}\b/gi, "[redacted]")
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, "[redacted]");
  if (redacted.length > 180 || /[\r\n]/.test(redacted)) return "details withheld";
  return redacted;
}

function snapshotHasDbValue(): boolean {
  return MANAGED_SECRET_NAMES.some((name) => secretSource(name) === "db");
}

type PgPool = {
  query(sql: string, params?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
  end(): Promise<void>;
};

let pool: PgPool | null = null;
let poolUrl: string | null = null;

async function pgStore(): Promise<SecretStore> {
  const url = secretsDatabaseUrl();
  if (!url) {
    throw new ManagedSecretCryptoError("DATABASE_URL is required to read managed secrets");
  }
  if (!pool || poolUrl !== url) {
    if (pool) {
      await pool.end().catch(() => undefined);
    }
    const imported = (await import("pg")) as {
      Pool?: new (opts: { connectionString: string; max: number }) => PgPool;
      default?: { Pool: new (opts: { connectionString: string; max: number }) => PgPool };
    };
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
         FROM era_managed_secrets`,
      );
      return result.rows.map(rowFromDb);
    },
    async upsert(row: SecretRow) {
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
          row.rotatedAt,
        ],
      );
    },
  };
}

function rowFromDb(row: Record<string, unknown>): SecretRow {
  return {
    name: String(row.name),
    ciphertext: String(row.ciphertext),
    previousCiphertext: row.previous_ciphertext == null ? null : String(row.previous_ciphertext),
    previousValidUntil: row.previous_valid_until == null ? null : new Date(String(row.previous_valid_until)),
    rotatedAt: new Date(String(row.rotated_at)),
  };
}

function isMissingTable(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code?: string }).code === "42P01";
}

async function activeStore(): Promise<SecretStore> {
  if (storeOverride) return storeOverride;
  return pgStore();
}

export async function refreshManagedSecrets(): Promise<void> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = refreshOnce().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function refreshOnce(): Promise<void> {
  let key: Buffer;
  try {
    key = loadMasterKey();
  } catch (err) {
    dropManagedEnvInProduction();
    if (isProductionNodeEnv()) throw err;
    return;
  }
  let rows: SecretRow[];
  try {
    rows = await (await activeStore()).list();
  } catch (err) {
    if (isMissingTable(err)) {
      dropManagedEnvInProduction();
      if (!missingTableWarned) {
        missingTableWarned = true;
        console.warn(
          "[managed-secrets] table era_managed_secrets is missing; production fails closed, other environments use env",
        );
      }
      if (isProductionNodeEnv()) throw err;
      return;
    }
    throw err;
  }
  const next = new Map<ManagedSecretName, ManagedSecretSnapshotEntry>();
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
    let previous: string | null = null;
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
      rotatedAt: row.rotatedAt.toISOString(),
    });
  }
  replaceManagedSecretsSnapshot(next);
}

/** Reload when the snapshot is older than maxAgeMs. Default 2s. */
export async function ensureManagedSecretsFresh(maxAgeMs = 2_000): Promise<void> {
  if (managedSecretsSnapshotAgeMs() <= maxAgeMs) return;
  await refreshManagedSecrets();
}

export function startManagedSecretsRefresh(intervalMs = 10_000): void {
  if (refreshTimer) return;
  refreshTimer = setInterval(() => {
    void refreshManagedSecrets().catch((err) => {
      console.warn(`[managed-secrets] refresh failed: ${formatManagedSecretsBootFailure(err)}`);
    });
  }, intervalMs);
  refreshTimer.unref?.();
}

export function managedSecretsRefreshTimerActive(): boolean {
  return refreshTimer !== null;
}

export type BootManagedSecretsOptions = {
  deadlineMs?: number;
  intervalMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

function defaultBootSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });
}

/**
 * Load the encrypted snapshot before any production catalog read.
 * The interval starts immediately, including when the first attempt fails.
 * Production retries until the deadline, then throws. No env fallback.
 */
export function bootManagedSecrets(opts?: BootManagedSecretsOptions): Promise<void> {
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

async function runBoot(opts?: BootManagedSecretsOptions): Promise<void> {
  const intervalMs = opts?.intervalMs ?? 10_000;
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
    const delay = Math.min(8_000, 500 * 2 ** Math.min(attempt - 1, 4));
    if (now() + delay > started + deadlineMs) {
      throw new Error(`[managed-secrets] boot refresh failed after ${attempt} attempts: ${last}`);
    }
    await sleep(delay);
  }
}

export async function stopManagedSecretsRefreshForTests(): Promise<void> {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = null;
  bootReady = false;
  bootInFlight = null;
  if (pool) {
    await pool.end().catch(() => undefined);
  }
  pool = null;
  poolUrl = null;
  missingTableWarned = false;
}

export type ManagedSecretStatus = {
  name: ManagedSecretName;
  source: "db" | "env" | "missing";
  rotatedAt: string | null;
  rotation: "allowed" | "keyring" | "data-key";
};

export async function listManagedSecretStatus(): Promise<ManagedSecretStatus[]> {
  await refreshManagedSecrets();
  return MANAGED_SECRET_NAMES.map((name) => {
    const rotation = secretRotationMode(name);
    return {
      name,
      source: secretSource(name),
      rotatedAt: secretRotatedAt(name),
      rotation: rotation === "unknown" ? "allowed" as const : rotation,
    };
  });
}

export async function rotateManagedSecret(name: string, now = Date.now()): Promise<{ rotatedAt: string }> {
  if (!isManagedSecretName(name)) {
    throw new Error(`unknown managed secret: ${name}`);
  }
  if (KEYRING_ROTATION_NAMES.has(name) || DATA_AT_REST_NAMES.has(name)) {
    throw new SecretRotationLockedError(name);
  }
  const key = loadMasterKey();
  await refreshManagedSecrets();
  const current = acceptedSecretValues(name, now)[0] ?? "";
  const next = randomBytes(32).toString("base64url");
  const rotatedAt = new Date(now);
  const row: SecretRow = {
    name,
    ciphertext: encryptManagedSecret(next, name, key),
    previousCiphertext: current ? encryptManagedSecret(current, name, key) : null,
    previousValidUntil: current ? new Date(now + ROTATION_WINDOW_MS) : null,
    rotatedAt,
  };
  await (await activeStore()).upsert(row);
  invalidateManagedSecretsSnapshot();
  await refreshManagedSecrets();
  if (!getSecret(name) || getSecret(name) !== next) {
    throw new Error(`rotate did not publish ${name}`);
  }
  return { rotatedAt: rotatedAt.toISOString() };
}
