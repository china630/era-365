import type { TicketStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { businessDayBounds } from "@/lib/business-day";
import { getFnbOrgProfile } from "@/lib/fnb-org-profile";
import { daySeqMapForReportRange } from "@/lib/ticket-helpers";
import { formatCsvTextCell } from "@/lib/checks-period.pure";
import { requestOrganizationId } from "@/lib/request-organization";
import {
  countsAsClosedSale,
  deriveListStatus,
  matchesChecksTab,
  type ChecksListStatus,
  type ChecksPeriodTab,
} from "@/lib/checks-period.pure";

export type { ChecksPeriodTab, ChecksListStatus } from "@/lib/checks-period.pure";
export {
  CHECKS_PERIOD_MAX_DAYS,
  isPeriodRangeValid,
  periodDaySpanInclusive,
} from "@/lib/checks-period.pure";

export type ChecksPeriodFilters = {
  outletId: string;
  fromYmd: string;
  toYmd: string;
  tab: ChecksPeriodTab;
  page: number;
  tableCode?: string;
  waiterLabel?: string;
  dayNo?: number;
  paymentMethod?: string;
};

export type ChecksPeriodRow = {
  id: string;
  dayNo: number | null;
  openedAt: string;
  closedAt: string | null;
  outletCode: string;
  outletName: string;
  tableCode: string | null;
  waiterLabel: string | null;
  covers: number;
  paymentMethod: string | null;
  discountAzn: number;
  totalAzn: number;
  status: TicketStatus;
  listStatus: ChecksListStatus;
  fiscalStatus: string;
  hasDiscount: boolean;
  hasRefund: boolean;
};

export type ChecksPeriodTotals = {
  closedCount: number;
  revenueAzn: number;
  discountAzn: number;
  refundAzn: number;
};

export type ChecksPeriodResult = {
  rows: ChecksPeriodRow[];
  total: number;
  page: number;
  pageSize: number;
  tabCounts: Record<ChecksPeriodTab, number>;
  totals: ChecksPeriodTotals;
  fromYmd: string;
  toYmd: string;
  businessDayStart: string;
};

const PAGE_SIZE = 50;

function timeRangeForPeriod(fromYmd: string, toYmd: string, businessDayStart: string) {
  const { start } = businessDayBounds(fromYmd, businessDayStart);
  const { end } = businessDayBounds(toYmd, businessDayStart);
  return { start, end };
}

type TicketRow = {
  id: string;
  status: TicketStatus;
  mergedIntoTicketId: string | null;
  openedAt: Date;
  closedAt: Date | null;
  waiterLabel: string | null;
  covers: number;
  paymentMethod: string | null;
  discountAzn: { toNumber?: () => number } | number;
  totalAzn: { toNumber?: () => number } | number;
  fiscalStatus: string;
  outlet: { code: string; name: string };
  table: { code: string } | null;
  payments: Array<{ status: string; amountAzn: { toNumber?: () => number } | number }>;
  _count: { movedLines: number };
};

function num(v: { toNumber?: () => number } | number): number {
  return typeof v === "number" ? v : Number(v);
}

function checksListStatusFromRow(row: TicketRow): ChecksListStatus {
  return deriveListStatus({
    status: row.status,
    mergedIntoTicketId: row.mergedIntoTicketId,
    movedLinesFromCount: row._count.movedLines,
    totalAzn: num(row.totalAzn),
  });
}

function rowMatchesPeriod(row: TicketRow, start: Date, end: Date): boolean {
  if (row.status === "OPEN" || row.status === "HELD") {
    return row.openedAt >= start && row.openedAt <= end;
  }
  const at = row.closedAt ?? row.openedAt;
  return at >= start && at <= end;
}

function buildWhereBase(outletId: string, start: Date, end: Date) {
  return {
    outletId,
    OR: [
      {
        status: { in: ["OPEN", "HELD"] as TicketStatus[] },
        openedAt: { gte: start, lte: end },
      },
      {
        status: { in: ["CLOSED", "VOID"] as TicketStatus[] },
        closedAt: { gte: start, lte: end },
      },
    ],
  };
}

const ticketInclude = {
  outlet: { select: { code: true, name: true } },
  table: { select: { code: true } },
  payments: { select: { status: true, amountAzn: true } },
  _count: { select: { movedLines: true } },
} as const;

function mapTicketToRow(row: TicketRow, dayNos: Map<string, number>): ChecksPeriodRow {
  const listStatus = checksListStatusFromRow(row);
  const discountAzn = num(row.discountAzn);
  const hasDiscount = discountAzn > 0;
  const sortAt = row.closedAt ?? row.openedAt;
  const refundAzn = row.payments
    .filter((p) => p.status === "REFUNDED" || num(p.amountAzn) < 0)
    .reduce((sum, p) => sum + Math.abs(num(p.amountAzn)), 0);
  const hasRefund = refundAzn > 0;
  return {
    id: row.id,
    dayNo: dayNos.get(row.id) ?? null,
    openedAt: row.openedAt.toISOString(),
    closedAt: row.closedAt?.toISOString() ?? null,
    outletCode: row.outlet.code,
    outletName: row.outlet.name,
    tableCode: row.table?.code ?? null,
    waiterLabel: row.waiterLabel,
    covers: row.covers,
    paymentMethod: row.paymentMethod,
    discountAzn,
    totalAzn: num(row.totalAzn),
    status: row.status,
    listStatus,
    fiscalStatus: row.fiscalStatus,
    hasDiscount,
    hasRefund,
    _sortAt: sortAt.getTime(),
  } as ChecksPeriodRow & { _sortAt: number };
}

function applyExtraFilters(rows: RowInternal[], filters: ChecksPeriodFilters): RowInternal[] {
  let out = rows;
  if (filters.tableCode?.trim()) {
    const code = filters.tableCode.trim().toLowerCase();
    out = out.filter((r) => (r.tableCode ?? "").toLowerCase().includes(code));
  }
  if (filters.waiterLabel?.trim()) {
    const w = filters.waiterLabel.trim().toLowerCase();
    out = out.filter((r) => (r.waiterLabel ?? "").toLowerCase().includes(w));
  }
  if (filters.dayNo != null && Number.isFinite(filters.dayNo)) {
    out = out.filter((r) => r.dayNo === filters.dayNo);
  }
  if (filters.paymentMethod?.trim()) {
    const m = filters.paymentMethod.trim().toUpperCase();
    out = out.filter((r) => (r.paymentMethod ?? "").toUpperCase() === m);
  }
  return out;
}

function computeTotals(rows: Array<ChecksPeriodRow & { refundAzn: number }>): ChecksPeriodTotals {
  let closedCount = 0;
  let revenueAzn = 0;
  let discountAzn = 0;
  let refundAzn = 0;
  for (const row of rows) {
    if (
      countsAsClosedSale({
        status: row.status,
        mergedIntoTicketId: null,
        listStatus: row.listStatus,
      })
    ) {
      closedCount += 1;
      revenueAzn += row.totalAzn;
      discountAzn += row.discountAzn;
    }
    refundAzn += row.refundAzn;
  }
  return {
    closedCount,
    revenueAzn: Math.round(revenueAzn * 100) / 100,
    discountAzn: Math.round(discountAzn * 100) / 100,
    refundAzn: Math.round(refundAzn * 100) / 100,
  };
}

type RowInternal = ChecksPeriodRow & { _sortAt: number; refundAzn: number };

export async function checksPeriodReport(filters: ChecksPeriodFilters): Promise<ChecksPeriodResult> {
  const profile = await getFnbOrgProfile();
  const businessDayStart = profile.businessDayStart;
  const { start, end } = timeRangeForPeriod(filters.fromYmd, filters.toYmd, businessDayStart);
  const organizationId = requestOrganizationId();

  const tickets = await prisma.ticket.findMany({
    where: buildWhereBase(filters.outletId, start, end),
    include: ticketInclude,
  });

  const dayNos = organizationId
    ? await daySeqMapForReportRange(
        organizationId,
        filters.fromYmd,
        filters.toYmd,
        businessDayStart,
      )
    : new Map<string, number>();

  let mapped: RowInternal[] = tickets
    .filter((row) => rowMatchesPeriod(row as TicketRow, start, end))
    .map((row) => {
      const refundAzn = (row as TicketRow).payments
        .filter((p) => p.status === "REFUNDED" || num(p.amountAzn) < 0)
        .reduce((sum, p) => sum + Math.abs(num(p.amountAzn)), 0);
      const base = mapTicketToRow(row as TicketRow, dayNos) as RowInternal;
      base.refundAzn = refundAzn;
      return base;
    });

  mapped.sort((a, b) => (b._sortAt ?? 0) - (a._sortAt ?? 0));

  const tabCounts: Record<ChecksPeriodTab, number> = {
    all: mapped.length,
    open: 0,
    closed: 0,
    discounted: 0,
    refund: 0,
    cancelled: 0,
  };
  for (const row of mapped) {
    if (matchesChecksTab("open", row)) tabCounts.open += 1;
    if (matchesChecksTab("closed", row)) tabCounts.closed += 1;
    if (matchesChecksTab("discounted", row)) tabCounts.discounted += 1;
    if (matchesChecksTab("refund", row)) tabCounts.refund += 1;
    if (matchesChecksTab("cancelled", row)) tabCounts.cancelled += 1;
  }

  const tabFiltered = mapped.filter((row) => matchesChecksTab(filters.tab, row));
  const extraFiltered = applyExtraFilters(tabFiltered, filters);
  const total = extraFiltered.length;
  const page = Math.max(1, filters.page);
  const slice = extraFiltered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const rows = slice.map(({ _sortAt: _, refundAzn: __, ...rest }) => rest);

  const allForTotals = applyExtraFilters(
    mapped.filter((row) => matchesChecksTab(filters.tab, row)),
    filters,
  );

  const totals = computeTotals(allForTotals);

  return {
    rows,
    total,
    page,
    pageSize: PAGE_SIZE,
    tabCounts,
    totals,
    fromYmd: filters.fromYmd,
    toYmd: filters.toYmd,
    businessDayStart,
  };
}

export function checksPeriodToCsv(rows: ChecksPeriodRow[]): string {
  const header = [
    "checkNo",
    "openedAt",
    "closedAt",
    "outlet",
    "table",
    "waiter",
    "guests",
    "paymentMethod",
    "discountAzn",
    "totalAzn",
    "status",
    "fiscalStatus",
  ];
  const lines = [header.join(",")];
  for (const row of rows) {
    const cells = [
      row.dayNo ?? "",
      row.openedAt,
      row.closedAt ?? "",
      formatCsvTextCell(row.outletCode),
      formatCsvTextCell(row.tableCode ?? ""),
      formatCsvTextCell(row.waiterLabel ?? ""),
      row.covers,
      formatCsvTextCell(row.paymentMethod ?? ""),
      row.discountAzn.toFixed(2),
      row.totalAzn.toFixed(2),
      formatCsvTextCell(row.listStatus),
      formatCsvTextCell(row.fiscalStatus),
    ];
    lines.push(cells.join(","));
  }
  return lines.join("\n");
}

export async function checksPeriodAllRowsForExport(
  filters: Omit<ChecksPeriodFilters, "page">,
): Promise<ChecksPeriodRow[]> {
  const report = await checksPeriodReport({ ...filters, page: 1 });
  if (report.total <= report.pageSize) return report.rows;
  const all: ChecksPeriodRow[] = [];
  const pages = Math.ceil(report.total / report.pageSize);
  for (let p = 1; p <= pages; p += 1) {
    const chunk = await checksPeriodReport({ ...filters, page: p });
    all.push(...chunk.rows);
  }
  return all;
}