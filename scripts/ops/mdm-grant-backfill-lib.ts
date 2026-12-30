/**
 * MDM PersonAccessGrant backfill — orchestrator MDM HTTP + managed secrets (same as app).
 */

import { randomBytes } from "node:crypto";
import {
  bootManagedSecrets,
  setSecretStoreForTests,
  stopManagedSecretsRefreshForTests,
  type BootManagedSecretsOptions,
  type SecretRow,
  type SecretStore,
} from "../../packages/satellite-kit/src/secrets/store";
import {
  encryptManagedSecret,
  masterKeyBytes,
} from "../../packages/satellite-kit/src/secrets/envelope";
import {
  resolveMdmInternalServiceToken,
  resolveOrchestratorBaseUrl,
} from "../../packages/satellite-kit/src/tenancy/resolve-orchestrator-url";

export type MdmGrantRow = {
  organizationId: string;
  globalPersonId: string;
  localRef?: string;
};

export type MdmBackfillPlan = {
  missing: MdmGrantRow[];
  alreadyGranted: number;
  skippedInvalid: number;
  errors: Array<{ row: MdmGrantRow; message: string }>;
};

export type MdmBackfillRuntime = {
  mdmToken: string;
  orchestratorBaseUrl: string;
};

/** Load MDM token from managed secrets DB (not plaintext env). */
export async function initMdmBackfillRuntime(
  bootOpts?: BootManagedSecretsOptions,
): Promise<MdmBackfillRuntime> {
  await bootManagedSecrets({
    deadlineMs: 75_000,
    intervalMs: 2_000,
    ...bootOpts,
  });
  const mdmToken = resolveMdmInternalServiceToken();
  if (!mdmToken?.trim()) {
    throw new Error("MDM_INTERNAL_SERVICE_TOKEN unavailable from managed secrets");
  }
  return {
    mdmToken,
    orchestratorBaseUrl: resolveOrchestratorBaseUrl().replace(/\/$/, ""),
  };
}

export function requireLocalBackfillOrganizationIds(ids: string[]): string[] {
  const unique = [...new Set(ids.map((s) => s.trim()).filter(Boolean))];
  if (!unique.length) {
    throw new Error(
      "No organizationId values from local MDM-linked rows (DISTINCT query returned zero)",
    );
  }
  return unique;
}

function mdmHeaders(token: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
    "x-service-token": token,
  };
}

function normalizeRow(row: MdmGrantRow): MdmGrantRow | null {
  const organizationId = row.organizationId?.trim();
  const globalPersonId = row.globalPersonId?.trim();
  if (!organizationId || !globalPersonId) return null;
  return { ...row, organizationId, globalPersonId };
}

export async function planMdmPersonAccessGrantBackfill(
  rows: MdmGrantRow[],
  runtime: MdmBackfillRuntime,
): Promise<MdmBackfillPlan> {
  const missing: MdmGrantRow[] = [];
  let alreadyGranted = 0;
  let skippedInvalid = 0;
  const errors: MdmBackfillPlan["errors"] = [];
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
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!res.ok) {
        errors.push({ row, message: `ops-profile HTTP ${res.status}` });
        continue;
      }
      const profile = (await res.json()) as { accessDenied?: boolean };
      if (profile.accessDenied) missing.push(row);
      else alreadyGranted += 1;
    } catch (err) {
      errors.push({
        row,
        message: err instanceof Error ? err.message : "ops-profile failed",
      });
    }
  }

  return { missing, alreadyGranted, skippedInvalid, errors };
}

export async function applyMdmPersonAccessGrantBackfill(
  rows: MdmGrantRow[],
  runtime: MdmBackfillRuntime,
): Promise<{ applied: number; failed: number }> {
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
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (res.ok) applied += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { applied, failed };
}

/** Test helper: managed snapshot only (no MDM_INTERNAL_SERVICE_TOKEN in env). */
export function installManagedMdmTokenForTests(tokenPlain: string): void {
  const master = randomBytes(32).toString("hex");
  process.env.ERA_SECRETS_MASTER_KEY = master;
  process.env.DATABASE_URL = "postgresql://local/era_satellite";
  process.env.ORCHESTRATOR_DB = "era_orchestrator";
  delete process.env.MDM_INTERNAL_SERVICE_TOKEN;
  const cipher = encryptManagedSecret(
    tokenPlain,
    "MDM_INTERNAL_SERVICE_TOKEN",
    masterKeyBytes(master),
  );
  const store: SecretStore = {
    async list(): Promise<SecretRow[]> {
      return [
        {
          name: "MDM_INTERNAL_SERVICE_TOKEN",
          ciphertext: cipher,
          previousCiphertext: null,
          previousValidUntil: null,
          rotatedAt: new Date(),
        },
      ];
    },
    async upsert() {
      return undefined;
    },
  };
  setSecretStoreForTests(store);
}

export function teardownManagedSecretsForTests(): void {
  stopManagedSecretsRefreshForTests();
  setSecretStoreForTests(null);
  delete process.env.ERA_SECRETS_MASTER_KEY;
  delete process.env.MDM_INTERNAL_SERVICE_TOKEN;
}