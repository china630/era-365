export const CHECKS_PERIOD_MAX_DAYS = 93;

export type ChecksPeriodTab =
  | "all"
  | "open"
  | "closed"
  | "discounted"
  | "refund"
  | "cancelled";

export type ChecksListStatus =
  | "OPEN"
  | "HELD"
  | "CLOSED"
  | "CANCELLED"
  | "TRANSFERRED";

export function periodDaySpanInclusive(fromYmd: string, toYmd: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromYmd) || !/^\d{4}-\d{2}-\d{2}$/.test(toYmd)) return null;
  const from = Date.parse(`${fromYmd}T12:00:00Z`);
  const to = Date.parse(`${toYmd}T12:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  if (to < from) return null;
  return Math.floor((to - from) / (24 * 60 * 60 * 1000)) + 1;
}

export function isPeriodRangeValid(fromYmd: string, toYmd: string): boolean {
  const span = periodDaySpanInclusive(fromYmd, toYmd);
  return span !== null && span >= 1 && span <= CHECKS_PERIOD_MAX_DAYS;
}

export function countsAsClosedSale(input: {
  status: string;
  mergedIntoTicketId: string | null;
  listStatus: ChecksListStatus;
}): boolean {
  if (input.listStatus === "TRANSFERRED") return false;
  return input.status === "CLOSED";
}

export function deriveListStatus(input: {
  status: string;
  mergedIntoTicketId: string | null;
  movedLinesFromCount: number;
  totalAzn?: number;
}): ChecksListStatus {
  if (input.mergedIntoTicketId) return "TRANSFERRED";
  const total = input.totalAzn ?? 0;
  if (input.status === "VOID" && input.movedLinesFromCount > 0) return "TRANSFERRED";
  if (
    input.status === "CLOSED" &&
    input.movedLinesFromCount > 0 &&
    total <= 0
  ) {
    return "TRANSFERRED";
  }
  if (input.status === "VOID") return "CANCELLED";
  if (input.status === "HELD") return "HELD";
  if (input.status === "OPEN") return "OPEN";
  return "CLOSED";
}

export function matchesChecksTab(
  tab: ChecksPeriodTab,
  row: {
    status: string;
    listStatus: ChecksListStatus;
    hasDiscount: boolean;
    hasRefund: boolean;
  },
): boolean {
  switch (tab) {
    case "all":
      return true;
    case "open":
      return row.status === "OPEN" || row.status === "HELD";
    case "closed":
      return row.listStatus === "CLOSED";
    case "discounted":
      return row.hasDiscount;
    case "refund":
      return row.hasRefund;
    case "cancelled":
      return row.listStatus === "CANCELLED";
    default:
      return true;
  }
}

/** Calendar day strictly before `ymd` (YYYY-MM-DD), for business-day presets. */
export function calendarDayBeforeYmd(ymd: string): string {
  const base = Date.parse(`${ymd}T00:00:00.000Z`);
  if (!Number.isFinite(base)) return ymd;
  const prev = new Date(base - 86_400_000);
  const y = prev.getUTCFullYear();
  const m = String(prev.getUTCMonth() + 1).padStart(2, "0");
  const d = String(prev.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const CSV_INJECTION_PREFIX = /^[=+\-@\t\r]/;

/** RFC-4180 quoting + spreadsheet formula neutralization for text cells. */
export function formatCsvTextCell(raw: string): string {
  let value = raw;
  if (CSV_INJECTION_PREFIX.test(value.trimStart()) || CSV_INJECTION_PREFIX.test(value)) {
    value = `'${value}`;
  }
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}