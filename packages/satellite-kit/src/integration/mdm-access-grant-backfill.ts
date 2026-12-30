/**
 * PersonAccessGrant backfill for satellite rows that already store globalPersonId
 * but were linked without organizationId on MDM resolve (SHARED / missing process bind).
 */

import type { MdmClientOptions } from "./person-identity.client";
import {
  ensurePersonAccessGrant,
  getPersonOpsProfile,
} from "./person-identity.client";

export type MdmLocalPersonLinkRow = {
  organizationId: string;
  globalPersonId: string;
  /** Optional label for logs (guest id, patient ref, …). */
  localRef?: string;
};

export type MdmAccessGrantBackfillPlan = {
  missing: MdmLocalPersonLinkRow[];
  alreadyGranted: number;
  skippedInvalid: number;
  errors: Array<{ row: MdmLocalPersonLinkRow; message: string }>;
};

function normalizeRow(row: MdmLocalPersonLinkRow): MdmLocalPersonLinkRow | null {
  const organizationId = row.organizationId?.trim();
  const globalPersonId = row.globalPersonId?.trim();
  if (!organizationId || !globalPersonId) return null;
  return { ...row, organizationId, globalPersonId };
}

/**
 * Check which local MDM links lack PersonAccessGrant for the owning org.
 * Uses ops-profile accessDenied — does not weaken MDM checks.
 */
export async function planMdmPersonAccessGrantBackfill(
  rows: MdmLocalPersonLinkRow[],
  opts?: MdmClientOptions,
): Promise<MdmAccessGrantBackfillPlan> {
  const missing: MdmLocalPersonLinkRow[] = [];
  let alreadyGranted = 0;
  let skippedInvalid = 0;
  const errors: MdmAccessGrantBackfillPlan["errors"] = [];

  for (const raw of rows) {
    const row = normalizeRow(raw);
    if (!row) {
      skippedInvalid += 1;
      continue;
    }
    try {
      const profile = await getPersonOpsProfile(row.globalPersonId, {
        ...opts,
        organizationId: row.organizationId,
      });
      if (!profile) {
        errors.push({ row, message: "ops-profile unavailable (MDM token / network)" });
        continue;
      }
      if (profile.accessDenied) {
        missing.push(row);
      } else {
        alreadyGranted += 1;
      }
    } catch (err) {
      errors.push({
        row,
        message: err instanceof Error ? err.message : "ops-profile failed",
      });
    }
  }

  return { missing, alreadyGranted, skippedInvalid, errors };
}

/** Idempotent upsert via orchestrator POST …/access-grant (canonical person id server-side). */
export async function applyMdmPersonAccessGrantBackfill(
  rows: MdmLocalPersonLinkRow[],
  opts?: MdmClientOptions,
): Promise<{ applied: number; failed: number }> {
  let applied = 0;
  let failed = 0;
  for (const raw of rows) {
    const row = normalizeRow(raw);
    if (!row) {
      failed += 1;
      continue;
    }
    const ok = await ensurePersonAccessGrant(
      row.globalPersonId,
      row.organizationId,
      opts,
    );
    if (ok) applied += 1;
    else failed += 1;
  }
  return { applied, failed };
}