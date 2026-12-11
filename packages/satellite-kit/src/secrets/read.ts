import { timingSafeSecretEqual } from "./compare";
import {
  DATA_AT_REST_NAMES,
  isManagedSecretName,
  KEYRING_ROTATION_NAMES,
  MANAGED_SECRET_NAMES,
  type ManagedSecretName,
} from "./catalog";

/** Nest ConfigService, or any test double with the same get(name). */
export type SecretConfigLike = {
  get(name: string): unknown;
};

export type ManagedSecretSource = "db" | "env" | "missing";

export type ManagedSecretSnapshotEntry = {
  value: string;
  previous: string | null;
  previousValidUntilMs: number | null;
  rotatedAt: string | null;
};

/**
 * One snapshot per process. Next bundles this module more than once (instrumentation,
 * middleware, route chunks), so module-level state would leave every copy but the
 * one that booted empty. Keep the state on globalThis under a registry symbol.
 */
type ManagedSecretsState = {
  snapshot: Map<ManagedSecretName, ManagedSecretSnapshotEntry>;
  at: number;
  cache: Map<string, { at: number; value: string }>;
};
const STATE_KEY = Symbol.for("era.managedSecrets");
const globalState = globalThis as typeof globalThis & { [STATE_KEY]?: ManagedSecretsState };
if (!globalState[STATE_KEY]) {
  globalState[STATE_KEY] = { snapshot: new Map(), at: 0, cache: new Map() };
}
const state: ManagedSecretsState = globalState[STATE_KEY];
const snapshot = state.snapshot;

export function managedSecretsSnapshotAgeMs(now = Date.now()): number {
  if (state.at === 0) return Number.POSITIVE_INFINITY;
  return now - state.at;
}

export function replaceManagedSecretsSnapshot(
  entries: Map<ManagedSecretName, ManagedSecretSnapshotEntry>,
  now = Date.now(),
): void {
  snapshot.clear();
  const published = new Set<ManagedSecretName>();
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

/** Production has no env source. Drop leftover managed names when the store cannot be read. */
export function dropManagedEnvInProduction(env: NodeJS.ProcessEnv = process.env): void {
  if (!isProductionNodeEnv(env)) return;
  for (const name of MANAGED_SECRET_NAMES) delete env[name];
}

export function resetManagedSecretsForTests(): void {
  snapshot.clear();
  state.at = 0;
  secretCache.clear();
}

export function invalidateManagedSecretsSnapshot(): void {
  state.at = 0;
}

export function isProductionNodeEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  return (env.NODE_ENV ?? "").trim().toLowerCase() === "production";
}

function envValue(name: string, env: NodeJS.ProcessEnv): string {
  return env[name]?.trim() ?? "";
}

function configValue(name: string, config?: SecretConfigLike | null): string {
  if (!config) return "";
  const raw = config.get(name);
  return typeof raw === "string" ? raw.trim() : "";
}

/**
 * Process env, then the same ConfigService the service used before this store.
 * A value already on `env` wins over ConfigService. Outside production, a missing
 * database and a missing master key leave the snapshot empty, so this is the fallback.
 * Production never reads env or ConfigService for a managed name.
 */
function envOrConfig(name: string, env: NodeJS.ProcessEnv, config?: SecretConfigLike | null): string {
  if (isManagedSecretName(name) && isProductionNodeEnv(env)) return "";
  return envValue(name, env) || configValue(name, config);
}

/**
 * Database snapshot first. Dev, test, and CI then use env and ConfigService.
 * Production reads a managed name only from the snapshot and throws the key name
 * when that row is absent. The error carries no value.
 */
export function getSecret(
  name: string,
  env: NodeJS.ProcessEnv = process.env,
  config?: SecretConfigLike | null,
): string {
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

export function secretSource(
  name: string,
  env: NodeJS.ProcessEnv = process.env,
  config?: SecretConfigLike | null,
): ManagedSecretSource {
  if (isManagedSecretName(name) && snapshot.get(name)?.value) return "db";
  if (envOrConfig(name, env, config)) return "env";
  return "missing";
}

export function secretRotatedAt(name: string): string | null {
  if (!isManagedSecretName(name)) return null;
  return snapshot.get(name)?.rotatedAt ?? null;
}

export function secretRotationMode(name: string): "allowed" | "keyring" | "data-key" | "unknown" {
  if (!isManagedSecretName(name)) return "unknown";
  if (KEYRING_ROTATION_NAMES.has(name)) return "keyring";
  if (DATA_AT_REST_NAMES.has(name)) return "data-key";
  return "allowed";
}

const secretCache = state.cache;

/**
 * JWT and other per-request verifiers. Reads the in-memory snapshot only.
 * Does not open Postgres. The 10s refresh updates `state.at`, which drops this cache.
 */
export function cachedSecret(
  name: string,
  env: NodeJS.ProcessEnv = process.env,
  config?: SecretConfigLike | null,
): string {
  if (isManagedSecretName(name)) {
    const row = snapshot.get(name);
    if (row?.value) {
      const hit = secretCache.get(name);
      if (hit && hit.at === state.at) return hit.value;
      secretCache.set(name, { at: state.at, value: row.value });
      return row.value;
    }
  }
  const value = getSecret(name, env, config);
  if (value && isManagedSecretName(name)) {
    secretCache.set(name, { at: state.at, value });
  }
  return value;
}

/** Current value, plus the previous value while its window is open. */
export function acceptedSecretValues(
  name: string,
  now = Date.now(),
  env: NodeJS.ProcessEnv = process.env,
  config?: SecretConfigLike | null,
): string[] {
  const out: string[] = [];
  if (isManagedSecretName(name)) {
    const row = snapshot.get(name);
    if (row?.value) out.push(row.value);
    if (
      row?.previous &&
      row.previousValidUntilMs != null &&
      now <= row.previousValidUntilMs
    ) {
      out.push(row.previous);
    }
  }
  if (out.length === 0) {
    const fromEnv = envOrConfig(name, env, config);
    if (fromEnv) out.push(fromEnv);
  }
  return out;
}

export function secretMatches(
  name: string,
  presented: string | null | undefined,
  now = Date.now(),
  env: NodeJS.ProcessEnv = process.env,
  config?: SecretConfigLike | null,
): boolean {
  const candidate = presented?.trim() ?? "";
  if (!candidate) return false;
  return acceptedSecretValues(name, now, env, config).some((value) =>
    timingSafeSecretEqual(value, candidate),
  );
}

export function satelliteBridgeHeaderOk(header: string | null | undefined, now = Date.now()): boolean {
  if (secretMatches("SATELLITE_BRIDGE_SECRET", header, now)) return true;
  return secretMatches("CLINIC_BRIDGE_SECRET", header, now);
}
