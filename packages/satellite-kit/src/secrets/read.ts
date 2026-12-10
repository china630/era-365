import { timingSafeSecretEqual } from "./envelope";
import {
  isManagedSecretName,
  KEYRING_ROTATION_NAMES,
  type ManagedSecretName,
} from "./catalog";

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
  for (const [name, entry] of entries) {
    snapshot.set(name, entry);
    if (entry.value) {
      process.env[name] = entry.value;
    }
  }
  snapshotAt = now;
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

/**
 * DB snapshot, then env. Production with neither throws the key name and no value.
 */
export function getSecret(name: string, env: NodeJS.ProcessEnv = process.env): string {
  if (isManagedSecretName(name)) {
    const row = snapshot.get(name);
    if (row?.value) return row.value;
  }
  const fromEnv = envValue(name, env);
  if (fromEnv) return fromEnv;
  if (isProductionNodeEnv(env)) {
    throw new Error(`${name} is required in production`);
  }
  return "";
}

export function secretSource(name: string, env: NodeJS.ProcessEnv = process.env): ManagedSecretSource {
  if (isManagedSecretName(name) && snapshot.get(name)?.value) return "db";
  if (envValue(name, env)) return "env";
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
export function acceptedSecretValues(name: string, now = Date.now(), env: NodeJS.ProcessEnv = process.env): string[] {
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
    const fromEnv = envValue(name, env);
    if (fromEnv) out.push(fromEnv);
  }
  return out;
}

export function secretMatches(name: string, presented: string | null | undefined, now = Date.now()): boolean {
  const candidate = presented?.trim() ?? "";
  if (!candidate) return false;
  return acceptedSecretValues(name, now).some((value) => timingSafeSecretEqual(value, candidate));
}

export function satelliteBridgeHeaderOk(header: string | null | undefined, now = Date.now()): boolean {
  if (secretMatches("SATELLITE_BRIDGE_SECRET", header, now)) return true;
  const clinic = process.env.CLINIC_BRIDGE_SECRET?.trim() ?? "";
  const candidate = header?.trim() ?? "";
  if (!clinic || !candidate) return false;
  return timingSafeSecretEqual(clinic, candidate);
}
