import { showApiError, showSuccess } from "@era/satellite-kit/ui";

export type AssignToastLine = {
  procedureCode: string;
  procedureName: string;
  qty: number;
};

export type AssignDayVerdict = {
  ymd: string;
  reason: string;
  block?: string;
  limit?: number;
  used?: number;
  codes?: string[];
  cabinFree?: string[];
  staffFree?: string[];
};

export type AssignToastMiss = {
  procedureCode?: string;
  procedureName?: string;
  ymd?: string;
  reason?: string;
  staffName?: string;
  hitAttemptCap?: boolean;
  /** OPEN drops — never checkout-morning hold (cabin FIXED only). */
  schedulingMode?: "OPEN" | "FIXED" | string;
  /** Aggregated unplaced sessions. Omitted means one session. */
  qty?: number;
  /** One verdict per checked day. Shown instead of the rolled-up reason. */
  days?: AssignDayVerdict[];
};

/** `YYYY-MM-DD` → `DD.MM` for a day line the doctor reads. */
export function assignDayLabel(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  return `${match[3]}.${match[2]}`;
}

/** Full civil date for unseated lists (`DD.MM.YYYY`). */
export function assignDayLabelFull(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  return `${match[3]}.${match[2]}.${match[1]}`;
}

export function readAssignDayVerdicts(value: unknown): AssignDayVerdict[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const days: AssignDayVerdict[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") continue;
    const day = row as {
      ymd?: unknown;
      reason?: unknown;
      block?: unknown;
      limit?: unknown;
      used?: unknown;
      codes?: unknown;
      cabinFree?: unknown;
      staffFree?: unknown;
    };
    if (typeof day.ymd !== "string" || typeof day.reason !== "string") continue;
    const codes = Array.isArray(day.codes)
      ? day.codes.filter((code): code is string => typeof code === "string" && code.length > 0)
      : [];
    const cabinFree = Array.isArray(day.cabinFree)
      ? day.cabinFree.filter((row): row is string => typeof row === "string" && row.length > 0)
      : [];
    const staffFree = Array.isArray(day.staffFree)
      ? day.staffFree.filter((row): row is string => typeof row === "string" && row.length > 0)
      : [];
    days.push({
      ymd: day.ymd,
      reason: day.reason,
      ...(typeof day.block === "string" && day.block ? { block: day.block } : {}),
      ...(typeof day.limit === "number" ? { limit: day.limit } : {}),
      ...(typeof day.used === "number" ? { used: day.used } : {}),
      ...(codes.length > 0 ? { codes } : {}),
      ...(cabinFree.length > 0 ? { cabinFree } : {}),
      ...(staffFree.length > 0 ? { staffFree } : {}),
    });
  }
  return days.length > 0 ? days : undefined;
}

type DayText = (key: string, values?: Record<string, string | number>) => string;

/** Doctor-facing text: one reason per checked day, no free-window list. */
export function formatAssignDayVerdicts(
  days: AssignDayVerdict[] | undefined,
  t: DayText,
  opts?: { hitAttemptCap?: boolean },
): string {
  if (!days?.length) return "";
  return days
    .map((day) => {
      let reason = packageAssignMissReasonText(day.reason, (key) => t(key), opts);
      if (
        day.reason === "day_full" &&
        day.block &&
        day.limit != null &&
        day.used != null
      ) {
        const codes = day.codes && day.codes.length > 0 ? `: ${day.codes.join(", ")}` : "";
        reason = t("packageAssignMissDayFullDetail", {
          block: day.block,
          used: day.used,
          limit: day.limit,
          codes,
        });
      }
      if (day.cabinFree?.length) {
        reason = `${reason}; ${t("packageAssignMissCabinFreeWindows", {
          windows: day.cabinFree.join(", "),
        })}`;
      }
      if (day.staffFree?.length) {
        reason = `${reason}; ${t("packageAssignMissStaffFreeWindows", {
          windows: day.staffFree.join(", "),
        })}`;
      }
      return t("packageAssignDayLine", { date: assignDayLabelFull(day.ymd), reason });
    })
    .join("; ");
}

export function missUnits(miss: AssignToastMiss): number {
  if (typeof miss.qty === "number" && Number.isFinite(miss.qty) && miss.qty > 0) {
    return Math.floor(miss.qty);
  }
  return 1;
}

/** Max lines shown in each outcome toast before “and N more”. */
export const PACKAGE_ASSIGN_TOAST_LINE_CAP = 8;

/**
 * Stay-horizon leftovers that should open checkout-morning ask (not a hard red miss).
 * Includes same_day / day_full: seater already walked the default tail (today…checkout−1)
 * and the only soft bucket left is departure morning.
 */
export function isPackageAssignNoonHold(miss: AssignToastMiss): boolean {
  if (miss.hitAttemptCap === true) return false;
  if (miss.schedulingMode === "OPEN") return false;
  return (
    miss.reason === "no_slot" ||
    miss.reason === "no_day" ||
    miss.reason === "same_day" ||
    miss.reason === "day_full"
  );
}

export function packageAssignMissReasonText(
  reason: string | undefined,
  t: (key: string) => string,
  opts?: { hitAttemptCap?: boolean },
): string {
  if (opts?.hitAttemptCap) return t("packageAssignMissSearchTimeout");
  if (reason === "no_staff" || reason === "staff_missing") return t("packageAssignMissNoStaff");
  if (reason === "staff_busy") return t("packageAssignMissStaffBusy");
  if (reason === "cabin_sex") return t("packageAssignMissCabinSex");
  if (reason === "no_cabin" || reason === "cabin_busy") return t("packageAssignMissNoCabin");
  if (reason === "day_full") return t("packageAssignMissDayFull");
  if (reason === "same_day") return t("packageAssignMissSameDay");
  if (reason === "rule") return t("packageAssignMissRule");
  if (reason === "rest_before_close") return t("packageAssignMissRestBeforeClose");
  if (reason === "patient_rest") return t("packageAssignMissPatientRest");
  if (reason === "no_slot") return t("packageAssignMissNoSlot");
  if (reason === "outside_hours") return t("packageAssignMissOutsideHours");
  if (reason === "anamnesis") return t("packageAssignMissAnamnesis");
  if (reason === "no_mode") return t("packageAssignMissNoBathMode");
  if (reason === "bath_rest") return t("packageAssignMissBathRest");
  if (reason === "series_rhythm") return t("packageAssignMissSeriesRhythm");
  if (reason === "week_full") return t("packageAssignMissWeekFull");
  if (reason === "closed") return t("packageAssignMissClosed");
  if (reason === "lunch") return t("packageAssignMissLunch");
  if (reason === "past_checkout") return t("packageAssignMissPastCheckout");
  if (reason === "checkout_noon") return t("packageAssignMissCheckoutNoon");
  if (reason === "PLACE_FAILED") return t("packageAssignPlaceFailed");
  return t("packageAssignMissNoDay");
}

export function formatPackageAssignMissLines(
  misses: AssignToastMiss[] | undefined,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  if (!misses?.length) return "";
  return misses
    .map((miss) => {
      const dayText = formatAssignDayVerdicts(miss.days, t, {
        hitAttemptCap: miss.hitAttemptCap === true,
      });
      const reasonText =
        dayText ||
        packageAssignMissReasonText(miss.reason, (key) => t(key), {
          hitAttemptCap: miss.hitAttemptCap === true,
        });
      const reason = miss.staffName?.trim() && !dayText
        ? t("packageAssignMissNamed", { date: "", reason: reasonText, name: miss.staffName.trim() })
        : reasonText;
      const who = miss.procedureName || miss.procedureCode;
      if (who && !dayText) return `${who}${miss.ymd ? ` (${miss.ymd})` : ""}: ${reason}`;
      if (who && dayText) return `${who}: ${dayText}`;
      return t("packageAssignMiss", { date: miss.ymd || "—", reason });
    })
    .filter((line, index, all) => all.indexOf(line) === index)
    .join("; ");
}

type ToastT = (key: string, values?: Record<string, string | number>) => string;

function mergeDayVerdicts(into: AssignDayVerdict[], extra: AssignDayVerdict[] | undefined): void {
  for (const day of extra ?? []) {
    if (into.some((row) => row.ymd === day.ymd && row.reason === day.reason)) continue;
    into.push(day);
  }
  into.sort((a, b) => a.ymd.localeCompare(b.ymd));
}

function toastBody(lines: string[], t: ToastT): string {
  if (lines.length <= PACKAGE_ASSIGN_TOAST_LINE_CAP) return lines.join("\n");
  const head = lines.slice(0, PACKAGE_ASSIGN_TOAST_LINE_CAP);
  const more = lines.length - PACKAGE_ASSIGN_TOAST_LINE_CAP;
  return [...head, t("packageAssignToastMore", { count: more, name: "" })].join("\n");
}

/** Placed qty per procedure code = requested − miss count for that code. */
export function buildPackageAssignPlacedLines(
  requested: AssignToastLine[],
  misses: AssignToastMiss[] | undefined,
  t: ToastT,
): string[] {
  const asked = new Map<string, { name: string; qty: number }>();
  for (const row of requested) {
    const code = row.procedureCode || row.procedureName;
    if (!code || row.qty < 1) continue;
    const prev = asked.get(code);
    const name = row.procedureName || row.procedureCode || code;
    if (prev) prev.qty += row.qty;
    else asked.set(code, { name, qty: row.qty });
  }
  const failed = new Map<string, number>();
  for (const miss of misses ?? []) {
    const code = miss.procedureCode || miss.procedureName || "";
    if (!code) continue;
    failed.set(code, (failed.get(code) ?? 0) + missUnits(miss));
  }
  const lines: string[] = [];
  for (const [code, row] of asked) {
    const placed = Math.max(0, row.qty - (failed.get(code) ?? 0));
    if (placed < 1) continue;
    lines.push(t("packageAssignPlaced", { count: placed, name: row.name }));
  }
  return lines;
}

/** Misses collapsed by SKU + reason (+ staff / cap). */
export function buildPackageAssignMissToastLines(
  misses: AssignToastMiss[] | undefined,
  t: ToastT,
): string[] {
  if (!misses?.length) return [];
  type Acc = {
    name: string;
    count: number;
    reasonKey: string | undefined;
    staffName: string;
    hitAttemptCap: boolean;
    days: AssignDayVerdict[];
  };
  const groups = new Map<string, Acc>();
  for (const miss of misses) {
    const name = miss.procedureName || miss.procedureCode || "—";
    const code = miss.procedureCode || name;
    // Same stay-horizon story as the outcome panel — one toast line per SKU.
    const reasonFamily =
      miss.reason === "no_slot" || miss.reason === "no_day" ? "horizon" : (miss.reason ?? "");
    const key = `${code}\0${reasonFamily}\0${miss.hitAttemptCap === true ? "1" : "0"}\0${miss.staffName?.trim() ?? ""}`;
    const prev = groups.get(key);
    const units = missUnits(miss);
    if (prev) {
      prev.count += units;
      if (miss.reason === "no_day" && prev.reasonKey === "no_slot") prev.reasonKey = "no_day";
      mergeDayVerdicts(prev.days, miss.days);
      continue;
    }
    const days: AssignDayVerdict[] = [];
    mergeDayVerdicts(days, miss.days);
    groups.set(key, {
      name,
      count: units,
      reasonKey: miss.reason,
      staffName: miss.staffName?.trim() ?? "",
      hitAttemptCap: miss.hitAttemptCap === true,
      days,
    });
  }
  return [...groups.values()].map((row) => {
    const dayText = formatAssignDayVerdicts(row.days, t, { hitAttemptCap: row.hitAttemptCap });
    const reasonText =
      dayText ||
      packageAssignMissReasonText(row.reasonKey, (key) => t(key, { count: 0, name: "" }), {
        hitAttemptCap: row.hitAttemptCap,
      });
    const reason = row.staffName
      ? t("packageAssignMissNamed", {
          count: 0,
          name: row.staffName,
          date: "",
          reason: reasonText,
        })
      : reasonText;
    return t("packageAssignNotPlacedLine", { count: row.count, name: row.name, reason });
  });
}

/**
 * At most two toasts for a Saxla/extras save:
 * green = list of placed SKU lines; red = list of missed SKU lines with reason.
 */
export function toastPackageAssignOutcome(
  requested: AssignToastLine[],
  misses: AssignToastMiss[] | undefined,
  t: ToastT,
): void {
  const placedLines = buildPackageAssignPlacedLines(requested, misses, t);
  const missLines = buildPackageAssignMissToastLines(misses, t);
  if (placedLines.length < 1 && missLines.length < 1) return;
  if (placedLines.length > 0) {
    showSuccess(toastBody(placedLines, t));
  }
  if (missLines.length > 0) {
    showApiError({ error: toastBody(missLines, t) });
  }
}
