/**
 * Save-outcome panel helpers for package / extras Saxla (CLI-57).
 * Quota still returns for unseated rows — this is an explanation layer only.
 */

export type AssignOutcomeMissInput = {
  procedureCode?: string;
  procedureName?: string;
  ymd?: string;
  reason?: string;
  qty?: number;
  staffName?: string;
  hitAttemptCap?: boolean;
  days?: Array<{
    ymd: string;
    reason: string;
    block?: string;
    limit?: number;
    used?: number;
    codes?: string[];
  }>;
};

export type AssignOutcomeRequested = {
  procedureCode: string;
  procedureName: string;
  qty: number;
};

export type AssignOutcomeMissRow = {
  key: string;
  procedureCode: string;
  procedureName: string;
  ymd?: string;
  reason?: string;
  staffName?: string;
  hitAttemptCap?: boolean;
  count: number;
  days?: AssignOutcomeMissInput["days"];
};

export type AssignSaveOutcome = {
  requestedQty: number;
  placedQty: number;
  missQty: number;
  misses: AssignOutcomeMissRow[];
};

function missUnitsFromInput(miss: AssignOutcomeMissInput): number {
  if (typeof miss.qty === "number" && Number.isFinite(miss.qty) && miss.qty > 0) {
    return Math.floor(miss.qty);
  }
  if (miss.days?.length) return miss.days.length;
  return 1;
}

export function buildAssignSaveOutcome(
  requested: AssignOutcomeRequested[],
  misses: AssignOutcomeMissInput[] | undefined,
): AssignSaveOutcome {
  let requestedQty = 0;
  for (const row of requested) {
    if (row.qty > 0) requestedQty += row.qty;
  }
  const missList = misses ?? [];
  const groups = new Map<string, AssignOutcomeMissRow>();
  for (const miss of missList) {
    const procedureCode = miss.procedureCode || miss.procedureName || "";
    const procedureName = miss.procedureName || miss.procedureCode || "—";
    // no_slot / no_day are the same stay-horizon story — one panel row per SKU+day.
    const reasonFamily =
      miss.reason === "no_slot" || miss.reason === "no_day" ? "horizon" : (miss.reason ?? "");
    const key = [
      procedureCode,
      miss.ymd ?? "",
      reasonFamily,
      miss.hitAttemptCap === true ? "1" : "0",
      miss.staffName?.trim() ?? "",
    ].join("\0");
    const prev = groups.get(key);
    if (prev) {
      prev.count += missUnitsFromInput(miss);
      // Prefer no_day copy when both horizon reasons fire for the same SKU+day.
      if (miss.reason === "no_day" && prev.reason === "no_slot") prev.reason = "no_day";
      if (miss.days?.length) prev.days = mergeOutcomeDays(prev.days, miss.days);
      continue;
    }
    groups.set(key, {
      key,
      procedureCode,
      procedureName,
      ymd: miss.ymd,
      reason: miss.reason,
      staffName: miss.staffName,
      hitAttemptCap: miss.hitAttemptCap === true,
      count: missUnitsFromInput(miss),
      ...(miss.days?.length ? { days: miss.days.map((day) => ({ ...day })) } : {}),
    });
  }
  const missRows = [...groups.values()];
  let missQty = 0;
  for (const miss of missList) missQty += missUnitsFromInput(miss);
  const placedQty = Math.max(0, requestedQty - missQty);
  return { requestedQty, placedQty, missQty, misses: missRows };
}

function mergeOutcomeDays(
  left: AssignOutcomeMissInput["days"],
  right: NonNullable<AssignOutcomeMissInput["days"]>,
): NonNullable<AssignOutcomeMissInput["days"]> {
  const out = [...(left ?? [])];
  for (const day of right) {
    if (out.some((row) => row.ymd === day.ymd && row.reason === day.reason)) continue;
    out.push({ ...day });
  }
  out.sort((a, b) => a.ymd.localeCompare(b.ymd));
  return out;
}

/** i18n key under patientCard.* for a short fix hint. */
export function packageAssignMissAdviceKey(
  reason: string | undefined,
  opts?: { hitAttemptCap?: boolean },
): string {
  if (opts?.hitAttemptCap) return "packageAssignAdviceBusy";
  switch (reason) {
    case "no_staff":
      return "packageAssignAdviceNoStaff";
    case "staff_missing":
      return "packageAssignAdviceStaffMissing";
    case "staff_busy":
      return "packageAssignAdviceStaffBusy";
    case "cabin_sex":
      return "packageAssignAdviceCabinSex";
    case "no_cabin":
    case "cabin_busy":
      return "packageAssignAdviceNoCabin";
    case "day_full":
      return "packageAssignAdviceDayFull";
    case "same_day":
      return "packageAssignAdviceSameDay";
    case "rule":
      return "packageAssignAdviceRule";
    case "patient_rest":
      return "packageAssignAdvicePatientRest";
    case "rest_before_close":
      return "packageAssignAdviceRestBeforeClose";
    case "no_slot":
      return "packageAssignAdviceNoSlot";
    case "anamnesis":
      return "packageAssignAdviceAnamnesis";
    case "no_mode":
      return "packageAssignAdviceNoBathMode";
    case "bath_rest":
      return "packageAssignAdviceBathRest";
    case "series_rhythm":
      return "packageAssignAdviceSeriesRhythm";
    case "week_full":
      return "packageAssignAdviceWeekFull";
    case "closed":
      return "packageAssignAdviceClosed";
    case "lunch":
      return "packageAssignAdviceLunch";
    case "past_checkout":
      return "packageAssignAdvicePastCheckout";
    case "checkout_noon":
      return "packageAssignAdviceCheckoutNoon";
    default:
      return "packageAssignAdviceNoDay";
  }
}
