/**
 * Package quota burn shared by the assign snapshot and paid-extra preflight.
 * Unseated PROPOSED (including same_day / checkout-morning holds) does not burn.
 * Those rows still exist for the checkout question and for same-day occupancy.
 */

import type { ProcedureOrderStatus } from "@prisma/client";

import {
  BATH_TRANSFER_PREFIX,
  bathTransferSku,
  isBathTransferQuota,
} from "@/domain/sanatorium/package-assign-quota";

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

/** Tenant switch. Missing or true burns a no-show. Only an explicit false spares it. */
export function noShowBurnsQuotaEnabled(value: boolean | null | undefined): boolean {
  return value !== false;
}

export type PackageQuotaStatusSets = {
  /** FIXED cabin rows that consume a package unit. */
  fixedBurn: ProcedureOrderStatus[];
  /** OPEN day-bucket rows that consume a package unit. SCHEDULED does not. */
  openBurn: ProcedureOrderStatus[];
  /** Realized rows cancelExcess must keep. SCHEDULED stays cancellable. */
  locked: ProcedureOrderStatus[];
};

/**
 * One list of which statuses burn package quota.
 * Card remaining, quotaUsed sync, billing, and cancelExcess all read this.
 */
export function packageQuotaStatusSets(noShowBurnsQuota: boolean): PackageQuotaStatusSets {
  const burns = noShowBurnsQuotaEnabled(noShowBurnsQuota);
  const fixedBurn: ProcedureOrderStatus[] = burns
    ? [...PACKAGE_QUOTA_BURN_STATUSES]
    : PACKAGE_QUOTA_BURN_STATUSES.filter((status) => status !== "NO_SHOW");
  const openBurn: ProcedureOrderStatus[] = burns
    ? ["CHECKED_IN", "COMPLETED", "NO_SHOW"]
    : ["CHECKED_IN", "COMPLETED"];
  const locked: ProcedureOrderStatus[] = burns
    ? ["COMPLETED", "CHECKED_IN", "NO_SHOW"]
    : ["COMPLETED", "CHECKED_IN"];
  return { fixedBurn, openBurn, locked };
}

export function procedureRowBurnsPackageQuota(input: {
  status: string;
  schedulingMode?: string | null;
  noShowBurnsQuota: boolean;
}): boolean {
  const sets = packageQuotaStatusSets(input.noShowBurnsQuota);
  const allowed = input.schedulingMode === "OPEN" ? sets.openBurn : sets.fixedBurn;
  return (allowed as readonly string[]).includes(input.status);
}

/** How many of these rows the card, sync, and billing must count. */
export function quotaBurnedFromRows(
  rows: ReadonlyArray<{ status: string; schedulingMode?: string | null }>,
  noShowBurnsQuota: boolean,
): number {
  return rows.filter((row) =>
    procedureRowBurnsPackageQuota({
      status: row.status,
      schedulingMode: row.schedulingMode,
      noShowBurnsQuota,
    }),
  ).length;
}

/** Circulation vs finished, ignoring PROPOSED / PENDING_PAY / CANCELLED. */
export function foldPackageQuotaBurn(
  status: string,
  row: { circ: number; consumed: number },
  opts?: { noShowBurnsQuota?: boolean },
): void {
  const burns = noShowBurnsQuotaEnabled(opts?.noShowBurnsQuota);
  if (status === "NO_SHOW" && !burns) return;
  if (status === "SCHEDULED" || status === "CHECKED_IN") row.circ += 1;
  else if (status === "COMPLETED" || status === "NO_SHOW") row.consumed += 1;
}

/**
 * Card remaining (2026-12-15 hotfix). The package card shows what Save can still
 * place: min(burn remaining, quotaTotal - live seats), where live seats =
 * inCirculation + consumed. An OPEN SCHEDULED row holds a seat before it burns.
 * Billing keeps burning OPEN only on CHECKED_IN / COMPLETED / NO_SHOW.
 */
export function packageCardRemainingByLiveSeats(input: {
  burnRemaining: number;
  quotaTotal: number;
  inCirculation: number;
  consumed: number;
}): number {
  const seatsHeld = input.inCirculation + input.consumed;
  return Math.min(input.burnRemaining, Math.max(0, input.quotaTotal - seatsHeld));
}

/**
 * Free package units a paid extra may not skip.
 * Procedure lines and bath transfers use live seats (OPEN SCHEDULED holds a place).
 * Labs and visits keep burn remaining. Billing burn is the `burned` input, unchanged.
 */
export function packageLineFreeForPaidExtra(input: {
  quotaTotal: number;
  burned: number;
  inCirculation: number;
  consumed: number;
  liveSeats: boolean;
}): number {
  const burnRemaining = packageQuotaRemaining(input.quotaTotal, input.burned);
  if (!input.liveSeats) return burnRemaining;
  return packageCardRemainingByLiveSeats({
    burnRemaining,
    quotaTotal: input.quotaTotal,
    inCirculation: input.inCirculation,
    consumed: Math.min(input.consumed, input.quotaTotal),
  });
}

/** Statuses the assign card loads before folding live seats. PROPOSED does not hold a seat. */
export const PACKAGE_QUOTA_LIVE_SEAT_STATUSES = [
  "PROPOSED",
  "SCHEDULED",
  "CHECKED_IN",
  "COMPLETED",
  "NO_SHOW",
] as const;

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
 * Quota lines that can still cover this SKU, in the order the assign modal spends them.
 * An open `XFER-*` whose target SKU matches (legacy `XFER-{sku}` and `XFER-{from}--{sku}`)
 * wins first, then the SKU's own line, then every block that lists the SKU — including a
 * block hidden from the procedure menu. A line with remaining 0 does not hide a later line.
 */
export function quotaCodesBlockingPaidExtra(input: {
  code: string;
  balanceCodes: readonly string[];
  membersByBlock: ReadonlyMap<string, readonly string[]> | Readonly<Record<string, readonly string[]>>;
}): string[] {
  const code = input.code.trim();
  if (!code) return [];
  const members = new Map<string, readonly string[]>(
    input.membersByBlock instanceof Map
      ? input.membersByBlock
      : Object.entries(input.membersByBlock),
  );
  const blockCodes: string[] = [];
  for (const [block, skus] of members) {
    if (skus.some((sku) => sku === code)) blockCodes.push(block);
  }
  const xferCodes = input.balanceCodes.filter(
    (quota) => isBathTransferQuota(quota) && bathTransferSku(quota) === code,
  );
  const ordered = [...xferCodes, code, `${BATH_TRANSFER_PREFIX}${code}`, ...blockCodes];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const quota of ordered) {
    if (seen.has(quota)) continue;
    seen.add(quota);
    out.push(quota);
  }
  return out;
}

/**
 * Remaining package quota for a bookable SKU.
 * Same line order as paid-extra preflight (`quotaCodesBlockingPaidExtra`).
 */
export function resolveSkuPackageQuota(input: {
  code: string;
  balances: ReadonlyArray<SkuQuotaBalance>;
  membersByBlock: ReadonlyMap<string, readonly string[]> | Readonly<Record<string, readonly string[]>>;
}): { rem: number; burnPool: string | null } {
  const code = input.code.trim();
  if (!code) return { rem: 0, burnPool: null };
  const byCode = new Map(input.balances.map((row) => [row.procedureCode, row]));
  for (const quota of quotaCodesBlockingPaidExtra({
    code,
    balanceCodes: input.balances.map((row) => row.procedureCode),
    membersByBlock: input.membersByBlock,
  })) {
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
