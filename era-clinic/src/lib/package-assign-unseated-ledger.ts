import {
  formatAssignDayVerdicts,
  missUnits,
  packageAssignMissReasonText,
  type AssignDayVerdict,
  type AssignToastMiss,
} from "@/lib/package-assign-toasts";

export function unseatedMissProcedureKey(miss: AssignToastMiss): string {
  return (miss.procedureCode || miss.procedureName || "").trim();
}

function daySignature(miss: AssignToastMiss): string {
  if (miss.days?.length) {
    return miss.days
      .map((day) => `${day.ymd}:${day.reason}`)
      .sort()
      .join("|");
  }
  return "course";
}

/** Roll-up miss without per-day scan: top-level `ymd` is often horizon tail, not the failing day. */
export function missShowsCourseWideScope(miss: AssignToastMiss): boolean {
  return !miss.days?.length;
}

function mergeDayVerdicts(into: AssignDayVerdict[], extra: AssignDayVerdict[] | undefined): void {
  for (const day of extra ?? []) {
    if (into.some((row) => row.ymd === day.ymd && row.reason === day.reason)) continue;
    into.push(day);
  }
  into.sort((a, b) => a.ymd.localeCompare(b.ymd));
}

/**
 * Collapse identical unseated rows (same SKU + reason + day verdicts) into one line with summed qty.
 */
export function collapseUnseatedLedgerMisses(misses: AssignToastMiss[]): AssignToastMiss[] {
  type Acc = Omit<AssignToastMiss, "days"> & { days: AssignDayVerdict[] };
  const groups = new Map<string, Acc>();
  for (const miss of misses) {
    const key = `${unseatedMissProcedureKey(miss)}\0${miss.reason ?? ""}\0${daySignature(miss)}`;
    const units = missUnits(miss);
    const prev = groups.get(key);
    if (!prev) {
      const days: AssignDayVerdict[] = [];
      mergeDayVerdicts(days, miss.days);
      groups.set(key, {
        ...miss,
        qty: units,
        days,
        ymd: miss.days?.length ? miss.ymd : undefined,
      });
      continue;
    }
    prev.qty = (prev.qty ?? 1) + units;
    mergeDayVerdicts(prev.days, miss.days);
  }
  return [...groups.values()].map((row) => {
    const { days, ...rest } = row;
    return {
      ...rest,
      days: days && days.length > 0 ? days : undefined,
    };
  });
}

/** Localized catalog title; falls back to stored miss label. */
export function resolveUnseatedMissProcedureName(
  miss: AssignToastMiss,
  nameByCode: ReadonlyMap<string, string> | Readonly<Record<string, string>>,
): string {
  const lookup =
    nameByCode instanceof Map
      ? (code: string) => nameByCode.get(code)
      : (code: string) => (nameByCode as Record<string, string>)[code];
  const code = miss.procedureCode?.trim();
  if (code) {
    const titled = lookup(code)?.trim();
    if (titled) return titled;
  }
  return (miss.procedureName || miss.procedureCode || "—").trim() || "—";
}

export function localizeUnseatedMisses(
  misses: AssignToastMiss[],
  nameByCode: ReadonlyMap<string, string> | Readonly<Record<string, string>>,
): AssignToastMiss[] {
  return misses.map((miss) => ({
    ...miss,
    procedureName: resolveUnseatedMissProcedureName(miss, nameByCode),
  }));
}

/**
 * Merge bottom-ledger misses across repeated Saxla in one open modal:
 * replace entries for procedures touched on this save; keep untouched unseated rows.
 */
export function mergeUnseatedLedgerMisses(
  previous: AssignToastMiss[],
  latest: AssignToastMiss[],
  touchedProcedureKeys: Iterable<string>,
): AssignToastMiss[] {
  const touched = new Set<string>();
  for (const key of touchedProcedureKeys) {
    const trimmed = key.trim();
    if (trimmed) touched.add(trimmed);
  }
  if (touched.size === 0) return [...previous];
  const kept = previous.filter((miss) => {
    const key = unseatedMissProcedureKey(miss);
    return key && !touched.has(key);
  });
  return collapseUnseatedLedgerMisses([...kept, ...latest]);
}

export function formatUnseatedLedgerLine(
  miss: AssignToastMiss,
  t: (key: string, values?: Record<string, string | number>) => string,
): string {
  const dayText = formatAssignDayVerdicts(miss.days, t, {
    hitAttemptCap: miss.hitAttemptCap === true,
  });
  const reason =
    dayText ||
    packageAssignMissReasonText(miss.reason, (key) => t(key), {
      hitAttemptCap: miss.hitAttemptCap === true,
    });
  const who = miss.procedureName || miss.procedureCode || "—";
  const count = missUnits(miss);
  const whoWithCount =
    count > 1
      ? `${count} × ${who}`
      : count >= 1
        ? `${who} (${t("packageAssignUnplacedSessionCount", { count })})`
        : who;
  if (dayText) return `${whoWithCount}: ${dayText}`;
  if (missShowsCourseWideScope(miss)) {
    const scope = t("packageAssignUnplacedCourseScope");
    return `${whoWithCount}: ${scope} — ${reason}`;
  }
  return `${whoWithCount}: ${reason}`;
}