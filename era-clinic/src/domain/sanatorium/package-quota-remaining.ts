/**
 * Package quota burn shared by the assign snapshot and paid-extra preflight.
 * Unseated PROPOSED (including same_day / checkout-morning holds) does not burn.
 * Those rows still exist for the checkout question and for same-day occupancy.
 */

import { bathTransferSku, isBathTransferQuota } from "@/domain/sanatorium/package-assign-quota";

export const PACKAGE_QUOTA_BURN_STATUSES = [
  "SCHEDULED",
  "CHECKED_IN",
  "COMPLETED",
  "NO_SHOW",
] as const;

export type PackageQuotaBurnStatus = (typeof PACKAGE_QUOTA_BURN_STATUSES)[number];

export function procedureStatusBurnsPackageQuota(status: string): boolean {
  return (PACKAGE_QUOTA_BURN_STATUSES as readonly string[]).includes(status);
}

/** Circulation vs finished, ignoring PROPOSED / PENDING_PAY / CANCELLED. */
export function foldPackageQuotaBurn(
  status: string,
  row: { circ: number; consumed: number },
): void {
  if (status === "SCHEDULED" || status === "CHECKED_IN") row.circ += 1;
  else if (status === "COMPLETED" || status === "NO_SHOW") row.consumed += 1;
}

export function packageQuotaRemaining(quotaTotal: number, burned: number): number {
  return Math.max(0, quotaTotal - Math.max(0, burned));
}

export type QuotaRemainingDetail = {
  procedureCode: string;
  procedureName: string;
  quotaCode: string;
  remaining: number;
  quotaTotal: number;
};

export type SkuQuotaBalance = {
  procedureCode: string;
  remaining: number;
  isPool?: boolean;
  isQuotaAlias?: boolean;
};

/**
 * Remaining package quota for a bookable SKU.
 * Order matches extras preflight: own line, exact XFER-{sku}, other XFER lines
 * for that SKU, then every block that lists the SKU — including a block hidden
 * from the procedure menu.
 * A line with remaining 0 does not hide a later block that still has quota.
 */
export function resolveSkuPackageQuota(input: {
  code: string;
  balances: ReadonlyArray<SkuQuotaBalance>;
  membersByBlock: ReadonlyMap<string, readonly string[]> | Readonly<Record<string, readonly string[]>>;
}): { rem: number; burnPool: string | null } {
  const code = input.code.trim();
  if (!code) return { rem: 0, burnPool: null };
  const byCode = new Map(input.balances.map((row) => [row.procedureCode, row]));
  const members = new Map<string, readonly string[]>(
    input.membersByBlock instanceof Map
      ? input.membersByBlock
      : Object.entries(input.membersByBlock),
  );
  const blockCodes: string[] = [];
  for (const [block, skus] of members) {
    if (skus.some((sku: string) => sku === code)) blockCodes.push(block);
  }
  const xferCodes = input.balances
    .map((row) => row.procedureCode)
    .filter((quota) => isBathTransferQuota(quota) && bathTransferSku(quota) === code);
  const ordered = [code, `XFER-${code}`, ...xferCodes, ...blockCodes];
  const seen = new Set<string>();
  for (const quota of ordered) {
    if (seen.has(quota)) continue;
    seen.add(quota);
    const line = byCode.get(quota);
    if (!line || line.remaining <= 0) continue;
    const ownDirect = quota === code && line.isPool !== true && line.isQuotaAlias !== true;
    return { rem: line.remaining, burnPool: ownDirect ? null : quota };
  }
  return { rem: 0, burnPool: null };
}

/**
 * Cap a form add at stay room and package remaining.
 * Overflow is reported so the UI can ask before creating a paid extra.
 */
export function planPackageAdd(input: {
  requestedQty: number;
  packageRemaining: number;
  stayFree: number;
  labCap?: number | null;
}): { inPackageQty: number; paidOverflow: number } {
  const stay = Math.max(0, Math.floor(input.stayFree));
  const requested = Math.max(0, Math.min(Math.floor(input.requestedQty), stay));
  const capped = input.labCap != null ? Math.min(requested, Math.max(0, input.labCap)) : requested;
  const rem = Math.max(0, Math.floor(input.packageRemaining));
  const inPackageQty = Math.min(capped, rem);
  const paidOverflow = Math.max(0, capped - inPackageQty);
  return { inPackageQty, paidOverflow };
}

/** Unified stepper: stay on the package while this goal is still inside remaining. */
export function lanePlusStep(input: {
  goal: number;
  fact: number;
  packageRemaining: number;
}): "package" | "paid" {
  const rem = Math.max(0, input.packageRemaining);
  if (input.goal < input.fact + rem) return "package";
  return "paid";
}

/** Checkout-morning seat must not exceed quota the doctor already reused. */
export function takeWithinQuota<T>(rows: ReadonlyArray<T>, room: number): { keep: T[]; drop: T[] } {
  const n = Math.max(0, Math.floor(room));
  return { keep: rows.slice(0, n), drop: rows.slice(n) };
}

export type QuotaDraftRow = { procedureCode: string; qty: number };

/**
 * QUOTA_REMAINING left paid rows in the form. Drop those codes from the paid
 * draft and move up to `remaining` back onto the package draft.
 */
export function recoverQuotaRemainingDraft<T extends QuotaDraftRow>(input: {
  extraDraft: ReadonlyArray<T>;
  failures: ReadonlyArray<{ procedureCode: string; remaining: number }>;
}): { extras: T[]; packageMoves: Array<{ procedureCode: string; qty: number }> } {
  const byCode = new Map<string, number>();
  for (const row of input.failures) {
    if (!row.procedureCode || byCode.has(row.procedureCode)) continue;
    byCode.set(row.procedureCode, Math.max(0, Math.floor(row.remaining)));
  }
  if (byCode.size === 0) {
    return { extras: [], packageMoves: [] };
  }
  const extras = input.extraDraft.filter((row) => !byCode.has(row.procedureCode));
  const packageMoves: Array<{ procedureCode: string; qty: number }> = [];
  for (const [procedureCode, remaining] of byCode) {
    const paid = input.extraDraft
      .filter((row) => row.procedureCode === procedureCode)
      .reduce((sum, row) => sum + Math.max(0, row.qty), 0);
    const qty = Math.min(remaining, paid);
    if (qty > 0) packageMoves.push({ procedureCode, qty });
  }
  return { extras, packageMoves };
}
