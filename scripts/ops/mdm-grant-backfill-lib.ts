/**
 * Standalone MDM PersonAccessGrant backfill helpers (bundled for production containers).
 * Uses orchestrator MDM HTTP only — no satellite-kit import (avoids managed-secret throws on load).
 */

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

function orchBaseUrl(): string {
  const raw =
    process.env.ORCHESTRATOR_URL?.trim() ||
    process.env.ERA_ORCHESTRATOR_URL?.trim() ||
    process.env.CONTROL_PLANE_URL?.trim() ||
    "";
  if (!raw) throw new Error("ORCHESTRATOR_URL (or ERA_ORCHESTRATOR_URL) is required");
  return raw.replace(/\/$/, "");
}

export function requireMdmServiceToken(): string {
  const t = process.env.MDM_INTERNAL_SERVICE_TOKEN?.trim();
  if (!t) {
    throw new Error("MDM_INTERNAL_SERVICE_TOKEN is required");
  }
  return t;
}

export function requireSatelliteEventToken(): string {
  const t = process.env.SATELLITE_EVENT_SERVICE_TOKEN?.trim();
  if (!t) {
    throw new Error("SATELLITE_EVENT_SERVICE_TOKEN is required for pool registry");
  }
  return t;
}

function mdmHeaders(token: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
    "x-service-token": token,
  };
}

/** SHARED pool registry (optional — failures are ignored when local DB org list is non-empty). */
export async function fetchPoolRegistryOrganizationIds(input: {
  satelliteKey: string;
  publicBaseUrl: string;
}): Promise<string[]> {
  const orch = orchBaseUrl();
  const token = requireSatelliteEventToken();
  const baseUrl = input.publicBaseUrl.replace(/\/$/, "");
  if (!baseUrl) {
    throw new Error("ERA_PUBLIC_BASE_URL (satellite public base URL) is required for pool registry");
  }
  const url = new URL(`${orch}/v1/internal/satellite-pool/members`);
  url.searchParams.set("satelliteKey", input.satelliteKey.trim());
  url.searchParams.set("baseUrl", baseUrl);
  const res = await fetch(url.toString(), {
    method: "GET",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error(`Pool registry HTTP ${res.status}`);
  }
  const body = (await res.json()) as { organizationIds?: unknown };
  const ids = Array.isArray(body.organizationIds) ? body.organizationIds : [];
  return [
    ...new Set(
      ids
        .map((s) => (typeof s === "string" ? s.trim() : ""))
        .filter(Boolean),
    ),
  ];
}

export function mergeOrganizationIdLists(...lists: string[][]): string[] {
  return [...new Set(lists.flat().map((s) => s.trim()).filter(Boolean))];
}

/** DEDICATED / ONPREM: single process org when registry is not used. */
export function dedicatedProcessOrganizationId(): string | undefined {
  const id =
    process.env.ERA_SATELLITE_ORGANIZATION_ID?.trim() ||
    process.env.ERA_BANK_ORGANIZATION_ID?.trim() ||
    process.env.ORGANIZATION_ID?.trim() ||
    "";
  return id || undefined;
}

export async function resolveBackfillOrganizationIds(input: {
  satelliteKey: string;
  publicBaseUrl: string;
  discoverLocalOrganizationIds: () => Promise<string[]>;
  topology?: string;
}): Promise<string[]> {
  const topology = (
    input.topology ||
    process.env.ERA_SATELLITE_DEPLOYMENT_TOPOLOGY ||
    process.env.ERA_DEPLOYMENT_TOPOLOGY ||
    "SHARED"
  ).trim();
  const local = await input.discoverLocalOrganizationIds();
  if (topology !== "SHARED") {
    const dedicated = dedicatedProcessOrganizationId();
    return mergeOrganizationIdLists(dedicated ? [dedicated] : [], local);
  }
  let registry: string[] = [];
  try {
    registry = await fetchPoolRegistryOrganizationIds({
      satelliteKey: input.satelliteKey,
      publicBaseUrl: input.publicBaseUrl,
    });
  } catch (err) {
    console.warn(
      "[mdm-grant-backfill] pool registry unavailable:",
      err instanceof Error ? err.message : String(err),
    );
  }
  const merged = mergeOrganizationIdLists(registry, local);
  if (!merged.length) {
    throw new Error("No organization ids from pool registry or local MDM-linked rows");
  }
  return merged;
}

function normalizeRow(row: MdmGrantRow): MdmGrantRow | null {
  const organizationId = row.organizationId?.trim();
  const globalPersonId = row.globalPersonId?.trim();
  if (!organizationId || !globalPersonId) return null;
  return { ...row, organizationId, globalPersonId };
}

/**
 * Dry-run check via GET ops-profile (writes OPS_PROFILE_READ audit on orchestrator — see runbook).
 */
export async function planMdmPersonAccessGrantBackfill(
  rows: MdmGrantRow[],
  opts?: { orchestratorUrl?: string; serviceToken?: string },
): Promise<MdmBackfillPlan> {
  const token = opts?.serviceToken?.trim() || requireMdmServiceToken();
  const base = (opts?.orchestratorUrl?.trim() || orchBaseUrl()).replace(/\/$/, "");
  const missing: MdmGrantRow[] = [];
  let alreadyGranted = 0;
  let skippedInvalid = 0;
  const errors: MdmBackfillPlan["errors"] = [];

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
          headers: mdmHeaders(token),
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
  opts?: { orchestratorUrl?: string; serviceToken?: string },
): Promise<{ applied: number; failed: number }> {
  const token = opts?.serviceToken?.trim() || requireMdmServiceToken();
  const base = (opts?.orchestratorUrl?.trim() || orchBaseUrl()).replace(/\/$/, "");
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
          headers: mdmHeaders(token),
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