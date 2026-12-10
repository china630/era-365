import { timingSafeSecretEqual } from "./compare";
import {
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

const snapshot = new Map<ManagedSecretName, ManagedSecretSnapshotEntry>();
let snapshotAt = 0;

export function managedSecretsSnapshotAgeMs(now = Date.now()): number {
  if (snapshotAt === 0) return Number.POSITIVE_INFINITY;
  return now - snapshotAt;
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
  snapshotAt = now;
}

/** Production has no env source. Drop leftover managed names when the store cannot be read. */
export function dropManagedEnvInProduction(env: NodeJS.ProcessEnv = process.env): void {
  if (!isProductionNodeEnv(env)) return;
  for (const name of MANAGED_SECRET_NAMES) delete env[name];
}

export function resetManagedSecretsForTests(): void {
  snapshot.clear();
  snapshotAt = 0;
}

export function invalidateManagedSecretsSnapshot(): void {
  snapshotAt = 0;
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

export function secretRotationMode(name: string): "allowed" | "keyring" | "unknown" {
  if (!isManagedSecretName(name)) return "unknown";
  return KEYRING_ROTATION_NAMES.has(name) ? "keyring" : "allowed";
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
  const clinic = process.env.CLINIC_BRIDGE_SECRET?.trim() ?? "";
  const candidate = header?.trim() ?? "";
  if (!clinic || !candidate) return false;
  return timingSafeSecretEqual(clinic, candidate);
}
