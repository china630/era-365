import type { ClinicCapacitySummary } from '@/lib/integration/clinic-capacity-client';

export const DEFAULT_CLINIC_CAPACITY_ALARM_THRESHOLD_PCT = 85;

export type ClinicCapacityAlarmPolicy = {
  clinicCapacityAlarmEnabled: boolean;
  clinicCapacityAlarmThresholdPct: number;
};

/** Occupied load 0–100. Remaining percent is the complement when slot counts are absent. */
export function clinicOccupiedLoadPct(summary: ClinicCapacitySummary): number | null {
  if (
    typeof summary.totalSlots === 'number' &&
    summary.totalSlots > 0 &&
    typeof summary.occupiedSlots === 'number'
  ) {
    return (summary.occupiedSlots / summary.totalSlots) * 100;
  }
  if (typeof summary.remainingPct === 'number') {
    return 100 - summary.remainingPct;
  }
  return null;
}

export function isClinicLoadOverThreshold(
  summary: ClinicCapacitySummary,
  thresholdPct: number,
): boolean {
  const load = clinicOccupiedLoadPct(summary);
  if (load == null) return summary.riskLevel !== 'ok';
  return load >= thresholdPct;
}

/**
 * Alarm is silent unless the org opted in. Under the threshold the hotel UI stays quiet.
 * Over the threshold the existing cockpit banner is allowed to render.
 */
export function applyClinicCapacityAlarm(
  policy: ClinicCapacityAlarmPolicy,
  summary: ClinicCapacitySummary | null,
): ClinicCapacitySummary | null {
  if (!policy.clinicCapacityAlarmEnabled || !summary) return null;
  if (!isClinicLoadOverThreshold(summary, policy.clinicCapacityAlarmThresholdPct)) return null;
  if (summary.riskLevel === 'ok') {
    return { ...summary, riskLevel: 'warning' };
  }
  return summary;
}

/** Hard block stays behind the same opt-in. Default off, so a silent hotel is not stopped. */
export function clinicCapacityBlockMessage(
  policy: ClinicCapacityAlarmPolicy,
  summary: ClinicCapacitySummary | null,
): string | null {
  if (!policy.clinicCapacityAlarmEnabled || !summary) return null;
  if (summary.bookingAllowed) return null;
  if (!isClinicLoadOverThreshold(summary, policy.clinicCapacityAlarmThresholdPct)) return null;
  return (
    summary.message ??
    `Clinic load is over ${policy.clinicCapacityAlarmThresholdPct}%`
  );
}
