import type { UnplacedDayVerdict, UnplacedPackageLine } from "@/domain/sanatorium/package-assign-seat-settle";
import type { PlacedLaterWarning } from "@/lib/placed-later-warnings";

export type PackageAssignAuditMiss = {
  ymd?: string;
  procedureCode?: string;
  procedureName?: string;
  reason?: string;
  staffName?: string;
  hitAttemptCap?: boolean;
  days?: UnplacedDayVerdict[];
};

export type PackageAssignAuditUnmoved = {
  orderId: string;
  procedureCode: string;
  reason: string;
};

/**
 * `package_assign` audit body. `misses[].days` is one verdict per checked day,
 * including optional `cabinFree` / `staffFree` Baku `HH:MM–HH:MM` ranges.
 */
export function packageAssignAuditPayload(input: {
  lineCount: number;
  placed: number;
  cancelled?: number;
  misses?: PackageAssignAuditMiss[];
  unplaced?: Array<Pick<UnplacedPackageLine, "procedureCode" | "qty" | "reason" | "days">>;
  unmoved?: PackageAssignAuditUnmoved[];
  startOn?: string | null;
  startHour?: number | null;
  startMinute?: number | null;
  startHm?: string | null;
  searchHour?: number | null;
  searchHm?: string | null;
  staffPrefCount?: number;
  seatMisses?: unknown[];
  placedLaterWarnings?: PlacedLaterWarning[];
}): Record<string, unknown> {
  const misses = input.misses ?? [];
  return {
    ...(input.startOn !== undefined ? { startOn: input.startOn } : {}),
    ...(input.startHour !== undefined ? { startHour: input.startHour } : {}),
    ...(input.startMinute !== undefined ? { startMinute: input.startMinute } : {}),
    ...(input.startHm !== undefined ? { startHm: input.startHm } : {}),
    ...(input.searchHour !== undefined ? { searchHour: input.searchHour } : {}),
    ...(input.searchHm !== undefined ? { searchHm: input.searchHm } : {}),
    lineCount: input.lineCount,
    placed: input.placed,
    ...(input.cancelled != null ? { cancelled: input.cancelled } : {}),
    ...(input.staffPrefCount != null ? { staffPrefCount: input.staffPrefCount } : {}),
    missCount: misses.length,
    misses: misses.map((row) => ({
      ymd: row.ymd ?? "",
      procedureCode: row.procedureCode ?? "",
      procedureName: row.procedureName ?? "",
      reason: row.reason ?? "",
      ...(row.staffName ? { staffName: row.staffName } : {}),
      ...(row.hitAttemptCap ? { hitAttemptCap: true } : {}),
      days: (row.days ?? []).map((day) => ({
        ymd: day.ymd,
        reason: day.reason,
        ...(day.block ? { block: day.block } : {}),
        ...(day.limit != null ? { limit: day.limit } : {}),
        ...(day.used != null ? { used: day.used } : {}),
        ...(day.codes && day.codes.length > 0 ? { codes: day.codes } : {}),
        ...(day.cabinFree && day.cabinFree.length > 0 ? { cabinFree: day.cabinFree } : {}),
        ...(day.staffFree && day.staffFree.length > 0 ? { staffFree: day.staffFree } : {}),
      })),
    })),
    ...(input.seatMisses ? { seatMisses: input.seatMisses } : {}),
    ...((input.placedLaterWarnings ?? []).length > 0
      ? {
          placedLaterWarnings: (input.placedLaterWarnings ?? []).map((row) => ({
            code: row.code,
            name: row.name,
            placedAt: row.placedAt,
            skippedDays: row.skippedDays.map((day) => ({
              date: day.date,
              ...(day.to ? { to: day.to } : {}),
              reason: day.reason,
            })),
          })),
        }
      : {}),
    unplaced: (input.unplaced ?? []).map((row) => ({
      procedureCode: row.procedureCode,
      qty: row.qty,
      reason: row.reason,
      ...(row.days && row.days.length > 0 ? { days: row.days } : {}),
    })),
    unmoved: (input.unmoved ?? []).map((row) => ({
      orderId: row.orderId,
      procedureCode: row.procedureCode,
      reason: row.reason,
    })),
  };
}
