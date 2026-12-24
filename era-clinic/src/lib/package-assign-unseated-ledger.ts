import {
  formatAssignDayVerdicts,
  formatPackageAssignMissLines,
  missUnits,
  packageAssignMissReasonText,
  type AssignToastMiss,
} from "@/lib/package-assign-toasts";

export function unseatedMissProcedureKey(miss: AssignToastMiss): string {
  return (miss.procedureCode || miss.procedureName || "").trim();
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
  return [...kept, ...latest];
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
  const countSuffix =
    count >= 1
      ? t("packageAssignUnplacedSessionCount", { count })
      : "";
  const whoWithCount = countSuffix ? `${who} (${countSuffix})` : who;
  if (dayText) return `${whoWithCount}: ${dayText}`;
  const fallback =
    formatPackageAssignMissLines([miss], t) || `${whoWithCount}: ${reason}`;
  return fallback;
}