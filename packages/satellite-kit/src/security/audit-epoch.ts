import {
  LEGACY_KEY_ID,
  loadKeyRing,
  parseKeyId,
  parsePreviousKeyList,
  type KeyRing,
} from "./pii-keyring";
import {
  computeAuditHash,
  verifyAuditHash,
  verifyAuditHashLegacy,
  type AuditHashPayload,
} from "./audit-hash";

export type AuditEpochRow = {
  epoch: number;
  keyId: string;
  organizationId: string | null;
  anchorHash: string | null;
  startedAt: Date;
};

export type AuditChainRecord = {
  id: string;
  createdAt: Date;
  hash: string | null;
  payload: Omit<AuditHashPayload, "prevHash">;
};

export type ChainVerifyResult = {
  total: number;
  compromisedIds: string[];
  anchorMismatches: string[];
  skippedLeadingNulls: number;
};

export function loadAuditHashRing(input: {
  currentSecret?: string | null;
  currentId?: string | null;
  previousList?: string | null;
  devFallback?: string | null;
}): { ring: KeyRing; secrets: Map<string, string> } {
  const current = input.currentSecret?.trim() || input.devFallback?.trim() || "";
  if (!current) {
    throw new Error("AUDIT_HASH_SECRET is required");
  }
  const ring = loadKeyRing({
    currentMaterial: current,
    currentId: input.currentId,
    previousList: input.previousList,
  });
  const secrets = new Map<string, string>();
  secrets.set(ring.currentId, current);
  for (const prev of parsePreviousKeyList(input.previousList)) {
    if (!secrets.has(prev.id)) secrets.set(prev.id, prev.material.trim());
  }
  return { ring, secrets };
}

export function secretForTimestamp(
  createdAt: Date,
  epochs: AuditEpochRow[],
  secrets: Map<string, string>,
  legacyKeyId = LEGACY_KEY_ID,
): { keyId: string; secret: string | undefined } {
  const ts = createdAt.getTime();
  let active: AuditEpochRow | undefined;
  for (const epoch of epochs) {
    if (epoch.startedAt.getTime() <= ts) {
      if (!active || epoch.epoch >= active.epoch) active = epoch;
    }
  }
  const keyId = active?.keyId ?? legacyKeyId;
  return { keyId, secret: secrets.get(keyId) };
}

/**
 * Walk one organization chain. Each row is checked with the secret of the epoch
 * that was open at `createdAt` (rows before the first epoch use `legacy`).
 * Does not reseal history.
 */
export function verifyAuditChainSegment(input: {
  rows: AuditChainRecord[];
  epochs: AuditEpochRow[];
  secrets: Map<string, string>;
  /** Finance treats any null hash as a break. Orchestrator skips nulls until the first hash. */
  nullHash: "compromised" | "skip-leading";
}): ChainVerifyResult {
  const compromisedIds: string[] = [];
  const anchorMismatches: string[] = [];
  let skippedLeadingNulls = 0;
  let prevHash: string | null = null;
  let chainStarted = false;
  const epochs = [...input.epochs].sort((a, b) => a.epoch - b.epoch);

  for (const row of input.rows) {
    if (!row.hash) {
      if (input.nullHash === "skip-leading" && !chainStarted) {
        skippedLeadingNulls += 1;
        continue;
      }
      compromisedIds.push(row.id);
      continue;
    }
    const { secret } = secretForTimestamp(row.createdAt, epochs, input.secrets);
    if (!secret) {
      compromisedIds.push(row.id);
      chainStarted = true;
      prevHash = row.hash;
      continue;
    }
    const chainOk = verifyAuditHash({ ...row.payload, prevHash }, secret, row.hash);
    const legacyOk = verifyAuditHashLegacy(row.payload, secret, row.hash);
    if (!chainOk && !legacyOk) compromisedIds.push(row.id);
    chainStarted = true;
    prevHash = row.hash;
  }

  for (const epoch of epochs) {
    if (!epoch.anchorHash) continue;
    let prior: AuditChainRecord | undefined;
    for (const row of input.rows) {
      if (row.createdAt.getTime() < epoch.startedAt.getTime()) prior = row;
    }
    const priorHash = prior?.hash ?? null;
    if (priorHash !== epoch.anchorHash) {
      anchorMismatches.push(`epoch-${epoch.epoch}`);
    }
  }

  return {
    total: input.rows.length,
    compromisedIds,
    anchorMismatches,
    skippedLeadingNulls,
  };
}

export function assertEpochOpenAllowed(input: {
  currentKeyId: string;
  ringKeyIds: string[];
  latestEpochKeyId: string | null;
  hashedRowCount: number;
}): { nextEpochHint: "new" } {
  const trimmed = input.currentKeyId?.trim() ?? "";
  if (!trimmed || trimmed === LEGACY_KEY_ID) {
    throw new Error(
      "AUDIT_HASH_SECRET_ID must be a new id (not legacy) before opening an epoch",
    );
  }
  const keyId = parseKeyId(trimmed);
  if (input.latestEpochKeyId === keyId) {
    throw new Error(`Epoch for key id ${keyId} is already open`);
  }
  if (input.hashedRowCount > 0 && !input.ringKeyIds.includes(LEGACY_KEY_ID) && !input.latestEpochKeyId) {
    throw new Error(
      "Put the previous AUDIT_HASH_SECRET in AUDIT_HASH_SECRET_PREVIOUS as legacy:<material> before opening the first epoch",
    );
  }
  if (
    input.latestEpochKeyId &&
    !input.ringKeyIds.includes(input.latestEpochKeyId) &&
    input.latestEpochKeyId !== keyId
  ) {
    throw new Error(
      `AUDIT_HASH_SECRET_PREVIOUS is missing key id ${input.latestEpochKeyId}`,
    );
  }
  return { nextEpochHint: "new" };
}

export function hashAuditPayload(payload: AuditHashPayload, secret: string): string {
  return computeAuditHash(payload, secret);
}
