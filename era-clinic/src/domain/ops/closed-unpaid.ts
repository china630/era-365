import type { ProcedureOrderStatus } from "@prisma/client";

/**
 * Nightly close of past paid-extras the guest never paid.
 *
 * Package lines (`inPackage`) are not selected. The existing NO_SHOW sweep still
 * owns missed package FIXED sessions. `autoPaidStay` labs are the "paid on open"
 * flag and stay on that path. `UNPAID_MISSED` still frees a cabin (checkout of a
 * future unpaid seat) and is a different status — this close does not release
 * the booking.
 *
 * NO_SHOW is left as NO_SHOW.
 */

export const PROCEDURE_CLOSABLE_STATUSES = ["PENDING_PAY", "SCHEDULED", "CHECKED_IN"] as const;
export const LAB_CLOSABLE_STATUSES = ["ORDERED", "COLLECTED"] as const;

export type ProcedureCloseRow = {
  inPackage: boolean;
  paidAt: Date | null;
  amountNet: number;
  status: string;
  scheduledAt: Date | null;
  completedAt?: Date | null;
};

export type LabCloseRow = {
  inPackage: boolean;
  paidAt: Date | null;
  settledAt?: Date | null;
  autoPaidStay?: boolean;
  amountNet: number;
  status: string;
  scheduledCollectionAt?: Date | null;
  createdAt: Date | null;
  /**
   * Linked sanatorium/clinic episode is still OPEN (guest in-house).
   * Night close skips the row; checkout closes it. Missing or closed episode
   * keeps the date rule. Procedure orders do not use this flag.
   */
  episodeOpen?: boolean;
};

/** Asia/Baku 00:30. Not the 02:00–02:45 deploy window or the 03:30 backup. */
export function isClosedUnpaidNightSlot(hour: number, minute: number): boolean {
  return hour === 0 && minute === 30;
}

export function shouldAutoCloseProcedure(row: ProcedureCloseRow, todayStart: Date): boolean {
  if (row.inPackage) return false;
  if (row.paidAt) return false;
  if (row.status === "NO_SHOW" || row.status === "CLOSED_UNPAID") return false;
  if (row.status === "COMPLETED" || row.completedAt) return false;
  if (!(PROCEDURE_CLOSABLE_STATUSES as readonly string[]).includes(row.status)) return false;
  if (!(Number(row.amountNet) > 0)) return false;
  if (!row.scheduledAt || row.scheduledAt.getTime() >= todayStart.getTime()) return false;
  return true;
}

export function shouldAutoCloseLab(row: LabCloseRow, todayStart: Date): boolean {
  if (row.episodeOpen === true) return false;
  if (row.inPackage) return false;
  if (row.autoPaidStay === true) return false;
  if (row.paidAt || row.settledAt) return false;
  if (row.status === "CLOSED_UNPAID" || row.status === "CANCELLED") return false;
  if (!(LAB_CLOSABLE_STATUSES as readonly string[]).includes(row.status)) return false;
  if (!(Number(row.amountNet) > 0)) return false;
  const when = row.scheduledCollectionAt ?? row.createdAt;
  if (!when || when.getTime() >= todayStart.getTime()) return false;
  return true;
}

/** Statuses that must not enter the owner hero, pending money, or Cəmi count. */
export const DASHBOARD_MONEY_EXCLUDED_STATUSES = ["NO_SHOW", "CLOSED_UNPAID", "CANCELLED"] as const;

/**
 * Never clinic cash, even when a stale paidAt remains.
 * Folio storno sets CANCELLED and does not clear paidAt.
 * PROPOSED is not in this list: Pay stamps paidAt before the seat exists.
 */
export const HERO_EXCLUDED_STATUSES = [
  "NO_SHOW",
  "CLOSED_UNPAID",
  "CANCELLED",
  "PENDING_PAY",
  "UNPAID_MISSED",
] as const;

/** Paid and already rendered. Cash window is paidAt, not completedAt. */
export const PAID_COMPLETED_STATUSES = ["COMPLETED"] as const satisfies readonly ProcedureOrderStatus[];

/** Collected and still open: future course seats, checked-in, or paid but not placed. */
export const PREPAID_OPEN_STATUSES = ["SCHEDULED", "CHECKED_IN", "PROPOSED"] as const satisfies readonly ProcedureOrderStatus[];

/** Still-open extras that can sit in «Ödəniş gözləyir» when the service date is today or later. */
export const PENDING_OPEN_STATUSES = ["PENDING_PAY", "SCHEDULED", "CHECKED_IN", "PROPOSED"] as const;

export function countsTowardBlockTotal(status: string): boolean {
  return !(DASHBOARD_MONEY_EXCLUDED_STATUSES as readonly string[]).includes(status);
}

/** Cash that is still revenue: paidAt in range, and a status that was not voided or never paid. */
export function procedurePaidCashWhere(
  range: { gte: Date; lt: Date },
  statuses: readonly ProcedureOrderStatus[],
) {
  return {
    inPackage: false as const,
    amountNet: { gt: 0 },
    paidAt: range,
    status: { in: [...statuses] },
  };
}

export function procedurePaidCompletedWhere(range: { gte: Date; lt: Date }) {
  return procedurePaidCashWhere(range, PAID_COMPLETED_STATUSES);
}

export function procedurePrepaidWhere(range: { gte: Date; lt: Date }) {
  return procedurePaidCashWhere(range, PREPAID_OPEN_STATUSES);
}

export function procedureHeroCashWhere(range: { gte: Date; lt: Date }) {
  return procedurePaidCashWhere(range, [...PAID_COMPLETED_STATUSES, ...PREPAID_OPEN_STATUSES]);
}

/**
 * Unpaid extras whose service date is still today or in the future, inside the report window.
 * Past unpaid rows are not «Ödəniş gözləyir» — the night job moves them to CLOSED_UNPAID.
 */
export function procedurePendingCashWhere(
  range: { gte: Date; lt: Date },
  todayStart: Date,
) {
  const gte = range.gte.getTime() > todayStart.getTime() ? range.gte : todayStart;
  return {
    inPackage: false as const,
    amountNet: { gt: 0 },
    paidAt: null,
    status: { in: [...PENDING_OPEN_STATUSES] },
    scheduledAt: { gte, lt: range.lt },
  };
}
