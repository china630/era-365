import { prisma } from "@/lib/prisma";
import { bakuDayBounds, todayBakuYmd } from "@/lib/baku-day";
import {
  countsTowardBlockTotal,
  procedurePaidCompletedWhere,
  procedurePendingCashWhere,
  procedurePrepaidWhere,
} from "@/domain/ops/closed-unpaid";
import {
  foldLabStatusSplit,
  foldProcedureStatusSplit,
  type StatusPackageSplitMaps,
} from "@/domain/ops/procedure-status-split";

export type DayBlockStat = {
  /** Non-cancelled package qty in the schedule window. */
  free: number;
  /** Non-cancelled extra qty in the schedule window (not cash). */
  paid: number;
  total: number;
  /** Hero AZN = amountPaidCompleted + amountPrepaid (cash stamped in range). */
  amount: number;
  /** Valid collected cash in the paidAt window. Cancelled, no-show, and unpaid are excluded. */
  amountPaid: number;
  countPaidCash: number;
  /** Slice of amountPaid whose status is already COMPLETED. */
  amountPaidCompleted: number;
  countPaidCompleted: number;
  /** Slice of amountPaid still SCHEDULED, CHECKED_IN, or paid PROPOSED. */
  amountPrepaid: number;
  countPrepaid: number;
  /** Paid COMPLETED extras whose completedAt (service day) is in range. */
  amountCompleted: number;
  countCompleted: number;
  /**
   * Unpaid extras still open (planned / registered / awaiting pay) whose service
   * date is today or later. Past NO_SHOW and CLOSED_UNPAID are not included.
   */
  amountPending: number;
  countPending: number;
  byStatusSplit: StatusPackageSplitMaps;
};

export type ExecutiveDayBlocks = {
  procedures: DayBlockStat;
  diagnostics: DayBlockStat;
  labs: DayBlockStat;
};

function emptyStat(split: StatusPackageSplitMaps): DayBlockStat {
  return {
    free: 0,
    paid: 0,
    total: 0,
    amount: 0,
    amountPaid: 0,
    countPaidCash: 0,
    amountPaidCompleted: 0,
    countPaidCompleted: 0,
    amountPrepaid: 0,
    countPrepaid: 0,
    amountCompleted: 0,
    countCompleted: 0,
    amountPending: 0,
    countPending: 0,
    byStatusSplit: split,
  };
}

function moneyNumber(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Package → free; non-package → paid qty. Money buckets use applyExtraMoney. */
export function addPackageLine(
  stat: DayBlockStat,
  input: { inPackage: boolean; amountNet?: number },
): void {
  stat.total += 1;
  if (input.inPackage) {
    stat.free += 1;
    return;
  }
  stat.paid += 1;
}

/** Credit honesty money buckets for one extra line (caller filters windows). */
export function applyExtraMoney(
  stat: DayBlockStat,
  input: {
    amountNet: number;
    paid?: boolean;
    paidCompleted?: boolean;
    prepaid?: boolean;
    completed?: boolean;
    pending?: boolean;
  },
): void {
  const amt = moneyNumber(input.amountNet);
  if (!(amt > 0)) return;
  if (input.paid) {
    stat.amountPaid += amt;
    stat.countPaidCash += 1;
  }
  if (input.paidCompleted) {
    stat.amountPaidCompleted += amt;
    stat.countPaidCompleted += 1;
    stat.amountPaid += amt;
    stat.countPaidCash += 1;
  }
  if (input.prepaid) {
    stat.amountPrepaid += amt;
    stat.countPrepaid += 1;
    stat.amountPaid += amt;
    stat.countPaidCash += 1;
  }
  if (input.completed) {
    stat.amountCompleted += amt;
    stat.countCompleted += 1;
  }
  if (input.pending) {
    stat.amountPending += amt;
    stat.countPending += 1;
  }
  stat.amount = stat.amountPaid;
}

export function isDiagnosticModality(
  kind: string | null | undefined,
  code: string | null | undefined,
): boolean {
  const foldedKind = (kind ?? "").toLowerCase();
  const foldedCode = (code ?? "").toUpperCase();
  return foldedKind === "imaging" || foldedKind === "functional" || foldedCode === "USG";
}

function bumpSplitCount(
  buckets: Map<string, number>,
  status: string,
  inPackage: boolean,
  count = 1,
): void {
  const key = `${status}\0${inPackage ? "1" : "0"}`;
  buckets.set(key, (buckets.get(key) ?? 0) + count);
}

function rowsFromBuckets(
  buckets: Map<string, number>,
): Array<{ status: string; inPackage: boolean; count: number }> {
  const rows: Array<{ status: string; inPackage: boolean; count: number }> = [];
  for (const [key, count] of buckets) {
    const [status, flag] = key.split("\0");
    rows.push({ status: status ?? "", inPackage: flag === "1", count });
  }
  return rows;
}

function foldProcedureGroups(
  groups: Array<{ status: string; inPackage: boolean; _count: { _all: number } }>,
  stat: DayBlockStat,
  buckets: Map<string, number>,
): void {
  for (const row of groups) {
    const count = row._count._all;
    bumpSplitCount(buckets, row.status, row.inPackage === true, count);
    if (!countsTowardBlockTotal(row.status)) continue;
    if (row.inPackage) {
      stat.free += count;
      stat.total += count;
    } else {
      stat.paid += count;
      stat.total += count;
    }
  }
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function applyAggMoney(
  stat: DayBlockStat,
  paidCompleted: { _sum: { amountNet: unknown }; _count: { _all: number } },
  prepaid: { _sum: { amountNet: unknown }; _count: { _all: number } },
  completed: { _sum: { amountNet: unknown }; _count: { _all: number } },
  pending: { _sum: { amountNet: unknown }; _count: { _all: number } },
): void {
  stat.amountPaidCompleted = moneyNumber(paidCompleted._sum.amountNet);
  stat.countPaidCompleted = paidCompleted._count._all;
  stat.amountPrepaid = moneyNumber(prepaid._sum.amountNet);
  stat.countPrepaid = prepaid._count._all;
  stat.amountPaid = roundMoney(stat.amountPaidCompleted + stat.amountPrepaid);
  stat.countPaidCash = stat.countPaidCompleted + stat.countPrepaid;
  stat.amountCompleted = moneyNumber(completed._sum.amountNet);
  stat.countCompleted = completed._count._all;
  stat.amountPending = moneyNumber(pending._sum.amountNet);
  stat.countPending = pending._count._all;
  stat.amount = stat.amountPaid;
}

/**
 * Owner KPI money + status×package×extra for procedures / diagnostics / labs.
 * Free/paid counts follow `inPackage` (schedule window) and skip
 * CANCELLED, NO_SHOW, and CLOSED_UNPAID (those stay on the status table only).
 * Hero AZN = paid-and-completed cash + prepaid still-open cash, both by paidAt.
 * Cancelled, no-show, closed-unpaid, pending-pay, and unpaid-missed never enter it.
 * amountCompleted is paid completions by completedAt (a different date than paidAt).
 *
 * Root cause of the inflated Kassada figure: Pay stamps paidAt on every future
 * session of a course at once. Those SCHEDULED seats were summed into the same
 * headline as completed cash. The completed line used completedAt and did not
 * require paidAt, so the two numbers are different populations. Nightly
 * auto-close does not cancel a row that already has paidAt, so turning that
 * setting off does not remove prepaid seats from the headline. A storno sets
 * CANCELLED and leaves paidAt; status is what keeps that void out of cash.
 */
export async function executiveDayBlocks(input: {
  from: Date;
  to: Date;
  now?: Date;
}): Promise<ExecutiveDayBlocks> {
  const procedureBuckets = new Map<string, number>();
  const labBuckets = new Map<string, number>();
  const diagBuckets = new Map<string, number>();

  const procedures = emptyStat(foldProcedureStatusSplit([]));
  const diagnostics = emptyStat(foldLabStatusSplit([]));
  const labs = emptyStat(foldLabStatusSplit([]));

  const range = { gte: input.from, lt: input.to };
  const now = input.now ?? new Date();
  const todayStart = bakuDayBounds(todayBakuYmd(now)).start;
  const extraMoneyBase = {
    inPackage: false as const,
    amountNet: { gt: 0 },
  };

  const [
    procedureGroups,
    procedurePaidCompleted,
    procedurePrepaid,
    procedureCompleted,
    procedurePending,
    imagingServices,
    labRows,
  ] = await Promise.all([
    prisma.procedureOrder.groupBy({
      by: ["status", "inPackage"],
      where: { scheduledAt: range },
      _count: { _all: true },
    }),
    prisma.procedureOrder.aggregate({
      where: procedurePaidCompletedWhere(range),
      _sum: { amountNet: true },
      _count: { _all: true },
    }),
    prisma.procedureOrder.aggregate({
      where: procedurePrepaidWhere(range),
      _sum: { amountNet: true },
      _count: { _all: true },
    }),
    prisma.procedureOrder.aggregate({
      where: {
        ...extraMoneyBase,
        status: "COMPLETED",
        paidAt: { not: null },
        completedAt: range,
      },
      _sum: { amountNet: true },
      _count: { _all: true },
    }),
    prisma.procedureOrder.aggregate({
      where: procedurePendingCashWhere(range, todayStart),
      _sum: { amountNet: true },
      _count: { _all: true },
    }),
    prisma.diagnosticService.findMany({
      where: {
        modality: {
          OR: [
            { kind: { in: ["imaging", "functional"] } },
            { code: { equals: "USG", mode: "insensitive" } },
          ],
        },
      },
      select: { id: true },
    }),
    prisma.labOrder.findMany({
      where: {
        OR: [
          { completedAt: range },
          { completedAt: null, createdAt: range },
          { paidAt: range },
        ],
      },
      select: {
        amountNet: true,
        inPackage: true,
        status: true,
        testCode: true,
        paidAt: true,
        settledAt: true,
        completedAt: true,
        createdAt: true,
        items: {
          orderBy: { sortOrder: "asc" },
          take: 1,
          select: { diagnosticServiceId: true },
        },
      },
    }),
  ]);

  foldProcedureGroups(procedureGroups, procedures, procedureBuckets);
  applyAggMoney(
    procedures,
    procedurePaidCompleted,
    procedurePrepaid,
    procedureCompleted,
    procedurePending,
  );
  procedures.byStatusSplit = foldProcedureStatusSplit(rowsFromBuckets(procedureBuckets));

  const imagingIds = new Set(imagingServices.map((row) => row.id));

  for (const row of labRows) {
    const serviceId = row.items[0]?.diagnosticServiceId;
    const diagnostic =
      (serviceId != null && imagingIds.has(serviceId)) ||
      row.testCode.toUpperCase().startsWith("USG");
    const targetStat = diagnostic ? diagnostics : labs;
    const targetBuckets = diagnostic ? diagBuckets : labBuckets;
    const inSchedWindow =
      (row.completedAt != null &&
        row.completedAt >= input.from &&
        row.completedAt < input.to) ||
      (row.completedAt == null &&
        row.createdAt >= input.from &&
        row.createdAt < input.to);

    if (inSchedWindow) {
      bumpSplitCount(targetBuckets, row.status, row.inPackage === true);
      if (countsTowardBlockTotal(row.status)) {
        addPackageLine(targetStat, { inPackage: row.inPackage === true });
      }
    }

    if (row.inPackage === true || !countsTowardBlockTotal(row.status)) continue;
    const amt = Number(row.amountNet);
    const paid =
      row.paidAt != null &&
      row.paidAt >= input.from &&
      row.paidAt < input.to;
    const labDone =
      row.status === "COMPLETED" ||
      row.status === "PUBLISHED" ||
      row.status === "RESULT_READY";
    const labOpen = row.status === "ORDERED" || row.status === "COLLECTED" || row.status === "IN_PROGRESS";
    const completed =
      labDone &&
      (row.paidAt != null || row.settledAt != null) &&
      row.completedAt != null &&
      row.completedAt >= input.from &&
      row.completedAt < input.to;
    const serviceAt = row.completedAt ?? row.createdAt;
    const pending =
      inSchedWindow &&
      row.paidAt == null &&
      moneyNumber(amt) > 0 &&
      (row.status === "ORDERED" || row.status === "COLLECTED") &&
      serviceAt >= todayStart;
    applyExtraMoney(targetStat, {
      amountNet: amt,
      paidCompleted: paid && labDone,
      prepaid: paid && labOpen,
      completed,
      pending,
    });
  }

  diagnostics.byStatusSplit = foldLabStatusSplit(rowsFromBuckets(diagBuckets));
  labs.byStatusSplit = foldLabStatusSplit(rowsFromBuckets(labBuckets));

  return { procedures, diagnostics, labs };
}
