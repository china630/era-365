import { addBakuDays, bakuDateKey, bakuHourMinute } from "@/lib/baku-day";
import type { PlacementDayVerdict } from "@/lib/procedure-slot-scan";
import type { PlannedPlacement } from "@/lib/procedure-slot-scan";
function assignDayLabel(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  return `${match[3]}.${match[2]}`;
}

function assignDayLabelFull(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export type PlacedLaterSkippedDay = {
  date: string;
  to?: string;
  reason: string;
};

export type PlacedLaterWarning = {
  code: string;
  name: string;
  placedAt: string;
  skippedDays: PlacedLaterSkippedDay[];
};

type DayReasonRow = { ymd: string; reason: string };

/** Merge consecutive civil days that share the same scan reason into one range. */
export function compressSkippedDayReasons(days: DayReasonRow[]): PlacedLaterSkippedDay[] {
  if (days.length === 0) return [];
  const sorted = [...days].sort((a, b) => a.ymd.localeCompare(b.ymd));
  const out: PlacedLaterSkippedDay[] = [];
  let start = sorted[0]!.ymd;
  let end = start;
  let reason = sorted[0]!.reason;
  for (let i = 1; i < sorted.length; i++) {
    const row = sorted[i]!;
    if (row.reason === reason && addBakuDays(end, 1) === row.ymd) {
      end = row.ymd;
      continue;
    }
    out.push(end === start ? { date: start, reason } : { date: start, to: end, reason });
    start = row.ymd;
    end = start;
    reason = row.reason;
  }
  out.push(end === start ? { date: start, reason } : { date: start, to: end, reason });
  return out;
}

export function compressPlacementDayVerdicts(days: PlacementDayVerdict[]): PlacedLaterSkippedDay[] {
  return compressSkippedDayReasons(
    days.filter((row) => row.ymd && row.reason).map((row) => ({ ymd: row.ymd, reason: row.reason })),
  );
}

export function plannedPlacementToPlacedLaterWarning(
  row: PlannedPlacement & { skippedDays?: PlacementDayVerdict[] },
): PlacedLaterWarning | null {
  if (!row.skippedDays?.length) return null;
  const skippedDays = compressPlacementDayVerdicts(row.skippedDays);
  if (skippedDays.length === 0) return null;
  return {
    code: row.procedureCode,
    name: row.procedureName,
    placedAt: row.slotStart.toISOString(),
    skippedDays,
  };
}

export function buildPlacedLaterWarningsFromPlanned(
  planned: Array<PlannedPlacement & { skippedDays?: PlacementDayVerdict[] }>,
): PlacedLaterWarning[] {
  const out: PlacedLaterWarning[] = [];
  for (const row of planned) {
    const warning = plannedPlacementToPlacedLaterWarning(row);
    if (warning) out.push(warning);
  }
  return out;
}

export function mergePlacedLaterWarnings(warnings: PlacedLaterWarning[]): PlacedLaterWarning[] {
  const seen = new Set<string>();
  const out: PlacedLaterWarning[] = [];
  for (const row of warnings) {
    const key = `${row.code}\0${row.placedAt}\0${JSON.stringify(row.skippedDays)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

function skippedDayLabel(row: PlacedLaterSkippedDay): string {
  if (row.to && row.to !== row.date) {
    return `${assignDayLabel(row.date)}–${assignDayLabel(row.to)}`;
  }
  return assignDayLabelFull(row.date);
}

function placedLaterReasonText(
  reason: string,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  if (reason === "no_staff" || reason === "staff_missing") {
    return t("packageAssignPlacedLaterDutyNoStaff");
  }
  if (reason === "outside_hours") {
    return t("packageAssignPlacedLaterOutsideHours");
  }
  const { packageAssignMissReasonText } =
    require("@/lib/package-assign-toasts") as typeof import("@/lib/package-assign-toasts");
  return packageAssignMissReasonText(reason, (key) => t(key));
}

/** Doctor-facing lines for a yellow post-save warning (one procedure per line). */
export function formatPlacedLaterWarningLines(
  warnings: PlacedLaterWarning[],
  t: (key: string, values?: Record<string, string | number>) => string,
): string[] {
  return warnings.map((row) => {
    const placedDate = new Date(row.placedAt);
    const when = t("packageAssignPlacedLaterWhen", {
      date: assignDayLabel(bakuDateKey(placedDate)),
      hm: formatHm(placedDate),
    });
    const skippedParts = row.skippedDays.map((day) =>
      t("packageAssignPlacedLaterSkipped", {
        days: skippedDayLabel(day),
        reason: placedLaterReasonText(day.reason, t),
      }),
    );
    return t("packageAssignPlacedLaterLine", {
      name: row.name || row.code,
      when,
      detail: skippedParts.join("; "),
    });
  });
}

function formatHm(d: Date): string {
  const { hour, minute } = bakuHourMinute(d);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Non-blocking yellow toast body after Saxla when the API returns `placedLaterWarnings`. */
export function placedLaterWarningToastText(
  value: unknown,
  t: (key: string, values?: Record<string, string | number>) => string,
): string | null {
  const rows = readPlacedLaterWarnings(value);
  if (rows.length === 0) return null;
  return formatPlacedLaterWarningLines(rows, t).join("\n");
}

export function readPlacedLaterWarnings(value: unknown): PlacedLaterWarning[] {
  if (!Array.isArray(value)) return [];
  const out: PlacedLaterWarning[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as {
      code?: unknown;
      name?: unknown;
      placedAt?: unknown;
      skippedDays?: unknown;
    };
    if (typeof row.code !== "string" || typeof row.placedAt !== "string") continue;
    const skippedDays: PlacedLaterSkippedDay[] = [];
    if (Array.isArray(row.skippedDays)) {
      for (const day of row.skippedDays) {
        if (!day || typeof day !== "object") continue;
        const d = day as { date?: unknown; to?: unknown; reason?: unknown };
        if (typeof d.date !== "string" || typeof d.reason !== "string") continue;
        skippedDays.push({
          date: d.date,
          ...(typeof d.to === "string" && d.to.length > 0 ? { to: d.to } : {}),
          reason: d.reason,
        });
      }
    }
    if (skippedDays.length === 0) continue;
    out.push({
      code: row.code,
      name: typeof row.name === "string" ? row.name : row.code,
      placedAt: row.placedAt,
      skippedDays,
    });
  }
  return out;
}