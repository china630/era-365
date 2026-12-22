import { normalizeLaneGate, type LaneGatePolicy } from "@/domain/sanatorium/lane-gate-policy";

/** Visible chips on `/admin/settings`, in tab order. */
export const SETTINGS_CHIPS = [
  "clinic",
  "procedures",
  "labs",
  "money",
  "card",
  "print",
  "system",
] as const;

export type SettingsChip = (typeof SETTINGS_CHIPS)[number];

const CHIP_ALIASES: Record<string, SettingsChip> = {
  finance: "money",
  day: "procedures",
  "working-hours": "procedures",
};

export function resolveSettingsChip(raw: string | null | undefined): SettingsChip {
  const value = String(raw ?? "").trim();
  if ((SETTINGS_CHIPS as readonly string[]).includes(value)) return value as SettingsChip;
  return CHIP_ALIASES[value] ?? "clinic";
}

const MODAL_TITLE_KEY: Record<SettingsChip, string> = {
  clinic: "editClinic",
  procedures: "editProcedures",
  labs: "editLabs",
  money: "editMoney",
  card: "editCard",
  print: "editPrint",
  system: "editSystem",
};

export function settingsModalTitleKey(chip: SettingsChip): string {
  return MODAL_TITLE_KEY[chip];
}

export const CARD_LIMIT_FIELDS = [
  { key: "patientCardResultsPreview", labelKey: "cardResultsPreview", min: 1, max: 50 },
  { key: "patientCardPlanPreview", labelKey: "cardPlanPreview", min: 1, max: 50 },
  { key: "patientCardHistoryPageSize", labelKey: "cardHistoryPageSize", min: 10, max: 100 },
  { key: "patientCardPlanPageSize", labelKey: "cardPlanPageSize", min: 10, max: 100 },
] as const;

export type CardLimitFieldKey = (typeof CARD_LIMIT_FIELDS)[number]["key"];

/**
 * Which settings tab owns a field. The page renders that field only when the
 * active chip matches, so Cancel on another tab cannot persist a stray edit.
 */
export const SETTINGS_FIELD_CHIP = {
  clinicName: "clinic",
  enabledPresets: "clinic",
  schedulingSlotMinutes: "procedures",
  defaultProcedureGapMinutes: "procedures",
  defaultAppointmentSlotMinutes: "procedures",
  procedureCheckInMode: "procedures",
  procedureCheckInWindow: "procedures",
  receptionProcedureCheckIn: "procedures",
  programSchedulingMode: "procedures",
  extraProcedureRoute: "procedures",
  laneGate: "procedures",
  hotelFolioRevenueCode: "money",
  doctorBonusPercentInHouse: "money",
  doctorBonusPercentWalkIn: "money",
  paidVisitValidityDays: "money",
  paidVisitDefaultMode: "money",
  noShowKeepsCharge: "money",
  noShowBurnsQuota: "money",
  capacityWarnPct: "money",
  patientCardResultsPreview: "card",
  patientCardPlanPreview: "card",
  patientCardHistoryPageSize: "card",
  patientCardPlanPageSize: "card",
  patientCardArchiveShowNonExecuted: "card",
} as const satisfies Record<string, SettingsChip>;

export type SettingsFieldId = keyof typeof SETTINGS_FIELD_CHIP;

export function settingsFieldChip(field: SettingsFieldId): SettingsChip {
  return SETTINGS_FIELD_CHIP[field];
}

export function laneGateForPatch(draft: LaneGatePolicy): LaneGatePolicy {
  return normalizeLaneGate(draft);
}

/** Drop uncommitted edits. Nested lane-gate flags are copied, not aliased. */
export function revertEditorSlice<T>(committed: T): T {
  return structuredClone(committed);
}
