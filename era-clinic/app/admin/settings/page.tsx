"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { loadHotelRevenueCodes } from "@/lib/hotel-revenue-client";
import {
  ALL_CLINIC_PRESETS,
  CLINIC_PRESET,
  type ClinicPresetCode,
} from "@/domain/presets/clinic-presets";
import {
  NAFTA_LANE_GATE,
  normalizeLaneGate,
  type LaneGatePolicy,
  type LaneId,
} from "@/domain/sanatorium/lane-gate-policy";
import {
  CARD_CONTAINER_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  CatalogField,
  DatePicker,
  Field,
  FieldSelect,
  FilterChips,
  FORM_STACK_CLASS,
  MODAL_CHECKBOX_CLASS,
  MODAL_FIELD_LABEL_CLASS,
  ModalFooter,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TABLE_ROW_ICON_BTN_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { GroupHoldPanel } from "@/components/sanatorium/GroupHoldPanel";
import { PrintSettingsPanel } from "@/components/print/PrintSettingsPanel";
import { AuditExemptPanel } from "@/components/admin/AuditExemptPanel";
import { NoShowDayCloseCard } from "@/components/admin/NoShowDayCloseCard";
import {
  CARD_LIMIT_FIELDS,
  laneGateForPatch,
  resolveSettingsChip,
  revertEditorSlice,
  settingsFieldChip,
  settingsModalTitleKey,
  SETTINGS_CHIPS,
  type SettingsChip,
} from "@/domain/settings/settings-page-model";

const PRESET_LABEL_KEY: Record<ClinicPresetCode, string> = {
  [CLINIC_PRESET.OUTPATIENT]: "presetOutpatient",
  [CLINIC_PRESET.INPATIENT_DAY]: "presetInpatientDay",
  [CLINIC_PRESET.SANATORIUM_CLINICAL]: "presetSanatoriumClinical",
  [CLINIC_PRESET.WELLNESS]: "presetWellness",
};

const TABLE_CHIPS = new Set<SettingsChip>(["clinic", "procedures", "money", "card"]);

type CardLimits = {
  patientCardResultsPreview: number;
  patientCardPlanPreview: number;
  patientCardHistoryPageSize: number;
  patientCardPlanPageSize: number;
};

type BathModeRow = { code: string; baths: number; rest: number };

type WorkHours = {
  dayStartHour: number;
  dayEndHour: number;
  lunchStartHour: number;
  lunchEndHour: number;
  closedWeekdays: number[];
  saturdayEndHour: number;
  shortenedDayEndHour: number;
  bathDayModes: BathModeRow[];
  defaultBathMode: string;
  closedDaySpendsOwedRest: boolean;
  closedDayResetsOpenStreak: boolean;
  weeklyNaftalanCap: number;
};

type LabTenantPolicy = {
  labStabilityDefaultHours: number;
  labAutoPublishDefault: boolean;
  labUnreleasedArchiveDays: number;
  lisUnmatchedAutoArchiveDays: number;
  lisUnmatchedRetentionDays: number;
  lisUnmatchedHighlightHours: number;
  lisUnmatchedAutoArchiveHours: number;
  lisUnmatchedLocalRetentionDays: number;
  lisUnmatchedArchiveOnCheckout: boolean;
  lisUnmatchedCheckoutGraceHours: number;
};

const LAB_POLICY_DEFAULTS: LabTenantPolicy = {
  labStabilityDefaultHours: 2,
  labAutoPublishDefault: false,
  labUnreleasedArchiveDays: 30,
  lisUnmatchedAutoArchiveDays: 7,
  lisUnmatchedRetentionDays: 90,
  lisUnmatchedHighlightHours: 24,
  lisUnmatchedAutoArchiveHours: 72,
  lisUnmatchedLocalRetentionDays: 30,
  lisUnmatchedArchiveOnCheckout: true,
  lisUnmatchedCheckoutGraceHours: 24,
};

type SchedulingDefaults = {
  schedulingSlotMinutes: number;
  defaultProcedureGapMinutes: number;
  defaultAppointmentSlotMinutes: number;
  procedureCheckInMode: "QR" | "CODE" | "MANUAL";
  procedureCheckInWindow: "STRICT" | "SAME_DAY";
  procedureCheckInSameDayUntil: string;
  receptionProcedureCheckIn: boolean;
  peakModeEnabled: boolean;
  peakDayEndHour: number;
  programSchedulingMode: "AFTER_CHECKUP" | "ON_CHECKIN";
  doctorBonusPercentInHouse: number;
  doctorBonusPercentWalkIn: number;
  paidVisitValidityDays: number;
  paidVisitDefaultMode: "UNLIMITED_WINDOW" | "SINGLE_VISIT_WINDOW";
  hotelFolioRevenueCode: string;
  noShowKeepsCharge: boolean;
  noShowBurnsQuota: boolean;
  patientCardArchiveShowNonExecuted: boolean;
  capacityWarnPct: number;
  capacityCriticalPct: number;
  capacityProcsPerGuestWeek: number;
  capacityGuestWarnEq: number | null;
  capacityGuestCriticalEq: number | null;
  capacityGuestEqMode: "off" | "warn" | "block";
  extraProcedureRoute: "PLAN_BEFORE_PAY" | "HOLD_UNTIL_PAY";
  paidPlacementMode: "AUTO" | "DAY_MANUAL" | "DAY_TIME_MANUAL";
  packageAssignSeatingBudgetMs: number;
};

const CARD_DEFAULTS: CardLimits = {
  patientCardResultsPreview: 5,
  patientCardPlanPreview: 15,
  patientCardHistoryPageSize: 25,
  patientCardPlanPageSize: 25,
};

function modesFrom(raw: unknown): BathModeRow[] {
  if (!Array.isArray(raw) || raw.length === 0) return WORK_DEFAULTS.bathDayModes;
  return raw
    .map((row) => ({
      code: String((row as BathModeRow).code ?? "").toUpperCase(),
      baths: Number((row as BathModeRow).baths) || 1,
      rest: Number((row as BathModeRow).rest) || 0,
    }))
    .filter((row) => row.code);
}

const WORK_DEFAULTS: WorkHours = {
  dayStartHour: 9,
  dayEndHour: 18,
  lunchStartHour: 13,
  lunchEndHour: 14,
  closedWeekdays: [0],
  saturdayEndHour: 13,
  shortenedDayEndHour: 13,
  bathDayModes: [
    { code: "2", baths: 2, rest: 1 },
    { code: "3", baths: 3, rest: 1 },
    { code: "4", baths: 4, rest: 1 },
    { code: "5", baths: 5, rest: 1 },
    { code: "ALTERNATING", baths: 1, rest: 1 },
  ],
  defaultBathMode: "3",
  closedDaySpendsOwedRest: true,
  closedDayResetsOpenStreak: true,
  weeklyNaftalanCap: 5,
};

const SCHED_DEFAULTS: SchedulingDefaults = {
  schedulingSlotMinutes: 5,
  defaultProcedureGapMinutes: 5,
  defaultAppointmentSlotMinutes: 30,
  procedureCheckInMode: "QR",
  procedureCheckInWindow: "STRICT",
  procedureCheckInSameDayUntil: "",
  receptionProcedureCheckIn: true,
  peakModeEnabled: false,
  peakDayEndHour: 22,
  programSchedulingMode: "AFTER_CHECKUP",
  doctorBonusPercentInHouse: 0,
  doctorBonusPercentWalkIn: 0,
  paidVisitValidityDays: 30,
  paidVisitDefaultMode: "UNLIMITED_WINDOW",
  hotelFolioRevenueCode: "",
  noShowKeepsCharge: true,
  noShowBurnsQuota: true,
  patientCardArchiveShowNonExecuted: true,
  capacityWarnPct: 15,
  capacityCriticalPct: 0,
  capacityProcsPerGuestWeek: 8,
  capacityGuestWarnEq: null,
  capacityGuestCriticalEq: null,
  capacityGuestEqMode: "off",
  extraProcedureRoute: "PLAN_BEFORE_PAY",
  paidPlacementMode: "AUTO",
  packageAssignSeatingBudgetMs: 60_000,
};

function parseGuestEqModeUi(raw: unknown): "off" | "warn" | "block" {
  const s = String(raw ?? "off").trim().toLowerCase();
  if (s === "warn" || s === "block") return s;
  return "off";
}

function parseOptionalEq(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return null;
  return Math.min(10000, Math.floor(n));
}

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

export default function ClinicAdminSettingsPage() {
  const t = useTranslations("adminSettings");
  const [revenueOptions, setRevenueOptions] = useState<{ value: string; label: string }[]>([]);
  const [revenueNotice, setRevenueNotice] = useState("");
  const tc = useTranslations("common");
  const tNav = useTranslations("nav");
  const [clinicName, setClinicName] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<"AUTO" | "NIGHT_AUDIT" | "DIRECT">("AUTO");
  const [enabledPresets, setEnabledPresets] = useState<ClinicPresetCode[]>([
    CLINIC_PRESET.OUTPATIENT,
  ]);
  const [cardLimits, setCardLimits] = useState<CardLimits>(CARD_DEFAULTS);
  const [workHours, setWorkHours] = useState<WorkHours>(WORK_DEFAULTS);
  const [schedDefaults, setSchedDefaults] = useState<SchedulingDefaults>(SCHED_DEFAULTS);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftPresets, setDraftPresets] = useState<ClinicPresetCode[]>([
    CLINIC_PRESET.OUTPATIENT,
  ]);
  const [draftCard, setDraftCard] = useState<CardLimits>(CARD_DEFAULTS);
  const [draftWork, setDraftWork] = useState<WorkHours>(WORK_DEFAULTS);
  const [draftSched, setDraftSched] = useState<SchedulingDefaults>(SCHED_DEFAULTS);
  const [laneGate, setLaneGate] = useState<LaneGatePolicy>(NAFTA_LANE_GATE);
  const [draftLaneGate, setDraftLaneGate] = useState<LaneGatePolicy>(NAFTA_LANE_GATE);
  const [draftLab, setDraftLab] = useState<LabTenantPolicy>(LAB_POLICY_DEFAULTS);
  const searchParams = useSearchParams();
  const router = useRouter();
  const [chip, setChip] = useState<SettingsChip>(() =>
    resolveSettingsChip(searchParams.get("chip")),
  );

  const selectChip = useCallback(
    (next: string) => {
      const resolved = resolveSettingsChip(next);
      setChip(resolved);
      const params = new URLSearchParams(searchParams.toString());
      if (resolved === "clinic") params.delete("chip");
      else params.set("chip", resolved);
      const qs = params.toString();
      router.replace(qs ? `/admin/settings?${qs}` : "/admin/settings", { scroll: false });
    },
    [router, searchParams],
  );

  useEffect(() => {
    const raw = searchParams.get("chip");
    const resolved = resolveSettingsChip(raw);
    setChip(resolved);
    if (raw && raw !== resolved) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("chip", resolved);
      router.replace(`/admin/settings?${params.toString()}`, { scroll: false });
    }
  }, [router, searchParams]);

  useEffect(() => {
    void fetch("/api/admin/consumable-delivery")
      .then((r) => (r.ok ? r.json() : null))
      .then((row) => {
        const mode = row?.mode ?? row?.data?.mode;
        if (mode === "AUTO" || mode === "NIGHT_AUDIT" || mode === "DIRECT") setDeliveryMode(mode);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    void fetch("/api/admin/settings")
      .then((r) => r.json())
      .then((d) => {
        const row = d.data ?? d;
        const name = row.clinicName ?? "Demo clinic";
        setClinicName(name);
        setDraft(name);
        const presets = (row.enabledPresets ?? [CLINIC_PRESET.OUTPATIENT]) as ClinicPresetCode[];
        setEnabledPresets(presets);
        setDraftPresets(presets);
        const limits: CardLimits = {
          patientCardResultsPreview:
            row.patientCardResultsPreview ?? CARD_DEFAULTS.patientCardResultsPreview,
          patientCardPlanPreview:
            row.patientCardPlanPreview ?? CARD_DEFAULTS.patientCardPlanPreview,
          patientCardHistoryPageSize:
            row.patientCardHistoryPageSize ?? CARD_DEFAULTS.patientCardHistoryPageSize,
          patientCardPlanPageSize:
            row.patientCardPlanPageSize ?? CARD_DEFAULTS.patientCardPlanPageSize,
        };
        setCardLimits(limits);
        setDraftCard(limits);
        const hours: WorkHours = {
          dayStartHour: row.dayStartHour ?? WORK_DEFAULTS.dayStartHour,
          dayEndHour: row.dayEndHour ?? WORK_DEFAULTS.dayEndHour,
          lunchStartHour: row.lunchStartHour ?? WORK_DEFAULTS.lunchStartHour,
          lunchEndHour: row.lunchEndHour ?? WORK_DEFAULTS.lunchEndHour,
          closedWeekdays: row.closedWeekdays ?? WORK_DEFAULTS.closedWeekdays,
          saturdayEndHour: row.saturdayEndHour ?? WORK_DEFAULTS.saturdayEndHour,
          shortenedDayEndHour: row.shortenedDayEndHour ?? WORK_DEFAULTS.shortenedDayEndHour,
          bathDayModes: modesFrom(row.bathDayModes),
          defaultBathMode: String(row.defaultBathMode ?? WORK_DEFAULTS.defaultBathMode).toUpperCase(),
          closedDaySpendsOwedRest: row.closedDaySpendsOwedRest !== false,
          closedDayResetsOpenStreak: row.closedDayResetsOpenStreak !== false,
          weeklyNaftalanCap:
            typeof row.weeklyNaftalanCap === "number" ? row.weeklyNaftalanCap : WORK_DEFAULTS.weeklyNaftalanCap,
        };
        setWorkHours(hours);
        setDraftWork(hours);
        const sched: SchedulingDefaults = {
          schedulingSlotMinutes:
            row.schedulingSlotMinutes ?? SCHED_DEFAULTS.schedulingSlotMinutes,
          defaultProcedureGapMinutes:
            row.defaultProcedureGapMinutes ?? SCHED_DEFAULTS.defaultProcedureGapMinutes,
          defaultAppointmentSlotMinutes:
            row.defaultAppointmentSlotMinutes ??
            SCHED_DEFAULTS.defaultAppointmentSlotMinutes,
          procedureCheckInMode:
            row.procedureCheckInMode ??
            (row.checkInRequiresQr === false ? "MANUAL" : "QR"),
          procedureCheckInWindow:
            row.procedureCheckInWindow === "SAME_DAY" ? "SAME_DAY" : "STRICT",
          procedureCheckInSameDayUntil: row.procedureCheckInSameDayUntil
            ? String(row.procedureCheckInSameDayUntil).slice(0, 10)
            : "",
          receptionProcedureCheckIn: row.receptionProcedureCheckIn !== false,
          peakModeEnabled: Boolean(row.peakModeEnabled ?? SCHED_DEFAULTS.peakModeEnabled),
          peakDayEndHour: row.peakDayEndHour ?? SCHED_DEFAULTS.peakDayEndHour,
          programSchedulingMode:
            row.programSchedulingMode === "ON_CHECKIN" ? "ON_CHECKIN" : "AFTER_CHECKUP",
          doctorBonusPercentInHouse: Number(row.doctorBonusPercentInHouse ?? 0),
          doctorBonusPercentWalkIn: Number(row.doctorBonusPercentWalkIn ?? 0),
          paidVisitValidityDays: Number(row.paidVisitValidityDays ?? 30),
          paidVisitDefaultMode:
            row.paidVisitDefaultMode === "SINGLE_VISIT_WINDOW"
              ? "SINGLE_VISIT_WINDOW"
              : "UNLIMITED_WINDOW",
          hotelFolioRevenueCode:
            row.hotelFolioRevenueCode ?? SCHED_DEFAULTS.hotelFolioRevenueCode,
          noShowKeepsCharge: row.noShowKeepsCharge !== false,
          noShowBurnsQuota: row.noShowBurnsQuota !== false,
          patientCardArchiveShowNonExecuted: row.patientCardArchiveShowNonExecuted !== false,
          capacityWarnPct:
            typeof row.capacityWarnPct === "number" ? row.capacityWarnPct : SCHED_DEFAULTS.capacityWarnPct,
          capacityCriticalPct:
            typeof row.capacityCriticalPct === "number"
              ? row.capacityCriticalPct
              : SCHED_DEFAULTS.capacityCriticalPct,
          capacityProcsPerGuestWeek:
            typeof row.capacityProcsPerGuestWeek === "number"
              ? row.capacityProcsPerGuestWeek
              : SCHED_DEFAULTS.capacityProcsPerGuestWeek,
          capacityGuestWarnEq: parseOptionalEq(row.capacityGuestWarnEq),
          capacityGuestCriticalEq: parseOptionalEq(row.capacityGuestCriticalEq),
          capacityGuestEqMode: parseGuestEqModeUi(row.capacityGuestEqMode),
          extraProcedureRoute:
            row.extraProcedureRoute === "HOLD_UNTIL_PAY" ? "HOLD_UNTIL_PAY" : "PLAN_BEFORE_PAY",
          paidPlacementMode:
            row.paidPlacementMode === "DAY_MANUAL" || row.paidPlacementMode === "DAY_TIME_MANUAL"
              ? row.paidPlacementMode
              : "AUTO",
          packageAssignSeatingBudgetMs:
            typeof row.packageAssignSeatingBudgetMs === "number"
              ? row.packageAssignSeatingBudgetMs
              : SCHED_DEFAULTS.packageAssignSeatingBudgetMs,
        };
        setSchedDefaults(sched);
        const loadedGate = normalizeLaneGate(row.laneGate);
        setLaneGate(loadedGate);
        setDraftLaneGate(loadedGate);
        setDraftSched(sched);
        const lab: LabTenantPolicy = {
          labStabilityDefaultHours:
            typeof row.labStabilityDefaultHours === "number"
              ? row.labStabilityDefaultHours
              : LAB_POLICY_DEFAULTS.labStabilityDefaultHours,
          labAutoPublishDefault: Boolean(row.labAutoPublishDefault ?? false),
          labUnreleasedArchiveDays:
            typeof row.labUnreleasedArchiveDays === "number"
              ? row.labUnreleasedArchiveDays
              : LAB_POLICY_DEFAULTS.labUnreleasedArchiveDays,
          lisUnmatchedAutoArchiveDays:
            typeof row.lisUnmatchedAutoArchiveDays === "number"
              ? row.lisUnmatchedAutoArchiveDays
              : LAB_POLICY_DEFAULTS.lisUnmatchedAutoArchiveDays,
          lisUnmatchedRetentionDays:
            typeof row.lisUnmatchedRetentionDays === "number"
              ? row.lisUnmatchedRetentionDays
              : LAB_POLICY_DEFAULTS.lisUnmatchedRetentionDays,
          lisUnmatchedHighlightHours:
            typeof row.lisUnmatchedHighlightHours === "number"
              ? row.lisUnmatchedHighlightHours
              : LAB_POLICY_DEFAULTS.lisUnmatchedHighlightHours,
          lisUnmatchedAutoArchiveHours:
            typeof row.lisUnmatchedAutoArchiveHours === "number"
              ? row.lisUnmatchedAutoArchiveHours
              : LAB_POLICY_DEFAULTS.lisUnmatchedAutoArchiveHours,
          lisUnmatchedLocalRetentionDays:
            typeof row.lisUnmatchedLocalRetentionDays === "number"
              ? row.lisUnmatchedLocalRetentionDays
              : LAB_POLICY_DEFAULTS.lisUnmatchedLocalRetentionDays,
          lisUnmatchedArchiveOnCheckout: Boolean(
            row.lisUnmatchedArchiveOnCheckout ?? LAB_POLICY_DEFAULTS.lisUnmatchedArchiveOnCheckout,
          ),
          lisUnmatchedCheckoutGraceHours:
            typeof row.lisUnmatchedCheckoutGraceHours === "number"
              ? row.lisUnmatchedCheckoutGraceHours
              : LAB_POLICY_DEFAULTS.lisUnmatchedCheckoutGraceHours,
        };
        setDraftLab(lab);
      });
  }, []);

  useEffect(() => {
    void loadHotelRevenueCodes().then((loaded) => {
      setRevenueOptions(loaded.options);
      setRevenueNotice(loaded.notice ? tc(loaded.notice) : "");
    });
  }, [tc]);

  function togglePreset(code: ClinicPresetCode) {
    setDraftPresets((prev) => {
      if (prev.includes(code)) {
        const next = prev.filter((p) => p !== code);
        return next.length > 0 ? next : [CLINIC_PRESET.OUTPATIENT];
      }
      return [...prev, code];
    });
  }

  async function save() {
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clinicName: draft.trim() || clinicName,
        enabledPresets: draftPresets,
        ...draftCard,
        ...draftWork,
        ...draftSched,
        ...draftLab,
        laneGate: laneGateForPatch(draftLaneGate),
        procedureCheckInSameDayUntil: draftSched.procedureCheckInSameDayUntil
          ? `${draftSched.procedureCheckInSameDayUntil}T12:00:00.000Z`
          : null,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      const row = d.data ?? d;
      const savedName = row.clinicName ?? draft;
      const savedPresets = (row.enabledPresets ?? draftPresets) as ClinicPresetCode[];
      setClinicName(savedName);
      setDraft(savedName);
      setEnabledPresets(savedPresets);
      setDraftPresets(savedPresets);
      const savedCard: CardLimits = {
        patientCardResultsPreview:
          row.patientCardResultsPreview ?? draftCard.patientCardResultsPreview,
        patientCardPlanPreview: row.patientCardPlanPreview ?? draftCard.patientCardPlanPreview,
        patientCardHistoryPageSize:
          row.patientCardHistoryPageSize ?? draftCard.patientCardHistoryPageSize,
        patientCardPlanPageSize: row.patientCardPlanPageSize ?? draftCard.patientCardPlanPageSize,
      };
      setCardLimits(savedCard);
      setDraftCard(savedCard);
      const savedHours: WorkHours = {
        dayStartHour: row.dayStartHour ?? draftWork.dayStartHour,
        dayEndHour: row.dayEndHour ?? draftWork.dayEndHour,
        lunchStartHour: row.lunchStartHour ?? draftWork.lunchStartHour,
        lunchEndHour: row.lunchEndHour ?? draftWork.lunchEndHour,
        closedWeekdays: row.closedWeekdays ?? draftWork.closedWeekdays,
        saturdayEndHour: row.saturdayEndHour ?? draftWork.saturdayEndHour,
        shortenedDayEndHour: row.shortenedDayEndHour ?? draftWork.shortenedDayEndHour,
        bathDayModes: modesFrom(row.bathDayModes),
        defaultBathMode: String(row.defaultBathMode ?? draftWork.defaultBathMode).toUpperCase(),
        closedDaySpendsOwedRest: row.closedDaySpendsOwedRest !== false,
        closedDayResetsOpenStreak: row.closedDayResetsOpenStreak !== false,
        weeklyNaftalanCap:
          typeof row.weeklyNaftalanCap === "number" ? row.weeklyNaftalanCap : draftWork.weeklyNaftalanCap,
      };
      setWorkHours(savedHours);
      setDraftWork(savedHours);
      const savedSched: SchedulingDefaults = {
        schedulingSlotMinutes:
          row.schedulingSlotMinutes ?? draftSched.schedulingSlotMinutes,
        defaultProcedureGapMinutes:
          row.defaultProcedureGapMinutes ?? draftSched.defaultProcedureGapMinutes,
        defaultAppointmentSlotMinutes:
          row.defaultAppointmentSlotMinutes ?? draftSched.defaultAppointmentSlotMinutes,
        procedureCheckInMode:
          row.procedureCheckInMode ?? draftSched.procedureCheckInMode,
        procedureCheckInWindow:
          row.procedureCheckInWindow === "SAME_DAY" ? "SAME_DAY" : "STRICT",
        procedureCheckInSameDayUntil: row.procedureCheckInSameDayUntil
          ? String(row.procedureCheckInSameDayUntil).slice(0, 10)
          : "",
        receptionProcedureCheckIn: row.receptionProcedureCheckIn !== false,
        peakModeEnabled: Boolean(row.peakModeEnabled ?? draftSched.peakModeEnabled),
        peakDayEndHour: row.peakDayEndHour ?? draftSched.peakDayEndHour,
        programSchedulingMode:
          row.programSchedulingMode === "ON_CHECKIN" ? "ON_CHECKIN" : "AFTER_CHECKUP",
        doctorBonusPercentInHouse: Number(
          row.doctorBonusPercentInHouse ?? draftSched.doctorBonusPercentInHouse,
        ),
        doctorBonusPercentWalkIn: Number(
          row.doctorBonusPercentWalkIn ?? draftSched.doctorBonusPercentWalkIn,
        ),
        paidVisitValidityDays: Number(
          row.paidVisitValidityDays ?? draftSched.paidVisitValidityDays,
        ),
        paidVisitDefaultMode:
          row.paidVisitDefaultMode === "SINGLE_VISIT_WINDOW"
            ? "SINGLE_VISIT_WINDOW"
            : draftSched.paidVisitDefaultMode,
        hotelFolioRevenueCode:
          row.hotelFolioRevenueCode ?? draftSched.hotelFolioRevenueCode,
        noShowKeepsCharge: row.noShowKeepsCharge !== false,
        noShowBurnsQuota: row.noShowBurnsQuota !== false,
        patientCardArchiveShowNonExecuted: row.patientCardArchiveShowNonExecuted !== false,
        capacityWarnPct:
          typeof row.capacityWarnPct === "number" ? row.capacityWarnPct : draftSched.capacityWarnPct,
        capacityCriticalPct:
          typeof row.capacityCriticalPct === "number"
            ? row.capacityCriticalPct
            : draftSched.capacityCriticalPct,
        capacityProcsPerGuestWeek:
          typeof row.capacityProcsPerGuestWeek === "number"
            ? row.capacityProcsPerGuestWeek
            : draftSched.capacityProcsPerGuestWeek,
        capacityGuestWarnEq: parseOptionalEq(
          row.capacityGuestWarnEq !== undefined
            ? row.capacityGuestWarnEq
            : draftSched.capacityGuestWarnEq,
        ),
        capacityGuestCriticalEq: parseOptionalEq(
          row.capacityGuestCriticalEq !== undefined
            ? row.capacityGuestCriticalEq
            : draftSched.capacityGuestCriticalEq,
        ),
        capacityGuestEqMode: parseGuestEqModeUi(
          row.capacityGuestEqMode ?? draftSched.capacityGuestEqMode,
        ),
        extraProcedureRoute:
          row.extraProcedureRoute === "HOLD_UNTIL_PAY" ? "HOLD_UNTIL_PAY" : "PLAN_BEFORE_PAY",
        paidPlacementMode:
          row.paidPlacementMode === "DAY_MANUAL" || row.paidPlacementMode === "DAY_TIME_MANUAL"
            ? row.paidPlacementMode
            : "AUTO",
        packageAssignSeatingBudgetMs:
          typeof row.packageAssignSeatingBudgetMs === "number"
            ? row.packageAssignSeatingBudgetMs
            : draftSched.packageAssignSeatingBudgetMs,
      };
      setSchedDefaults(savedSched);
      setDraftSched(savedSched);
      const savedGate = normalizeLaneGate(row.laneGate);
      setLaneGate(savedGate);
      setDraftLaneGate(savedGate);
      const savedLab: LabTenantPolicy = {
        labStabilityDefaultHours:
          typeof row.labStabilityDefaultHours === "number"
            ? row.labStabilityDefaultHours
            : draftLab.labStabilityDefaultHours,
        labAutoPublishDefault: Boolean(row.labAutoPublishDefault ?? draftLab.labAutoPublishDefault),
        labUnreleasedArchiveDays:
          typeof row.labUnreleasedArchiveDays === "number"
            ? row.labUnreleasedArchiveDays
            : draftLab.labUnreleasedArchiveDays,
        lisUnmatchedAutoArchiveDays:
          typeof row.lisUnmatchedAutoArchiveDays === "number"
            ? row.lisUnmatchedAutoArchiveDays
            : draftLab.lisUnmatchedAutoArchiveDays,
        lisUnmatchedRetentionDays:
          typeof row.lisUnmatchedRetentionDays === "number"
            ? row.lisUnmatchedRetentionDays
            : draftLab.lisUnmatchedRetentionDays,
        lisUnmatchedHighlightHours:
          typeof row.lisUnmatchedHighlightHours === "number"
            ? row.lisUnmatchedHighlightHours
            : draftLab.lisUnmatchedHighlightHours,
        lisUnmatchedAutoArchiveHours:
          typeof row.lisUnmatchedAutoArchiveHours === "number"
            ? row.lisUnmatchedAutoArchiveHours
            : draftLab.lisUnmatchedAutoArchiveHours,
        lisUnmatchedLocalRetentionDays:
          typeof row.lisUnmatchedLocalRetentionDays === "number"
            ? row.lisUnmatchedLocalRetentionDays
            : draftLab.lisUnmatchedLocalRetentionDays,
        lisUnmatchedArchiveOnCheckout: Boolean(
          row.lisUnmatchedArchiveOnCheckout ?? draftLab.lisUnmatchedArchiveOnCheckout,
        ),
        lisUnmatchedCheckoutGraceHours:
          typeof row.lisUnmatchedCheckoutGraceHours === "number"
            ? row.lisUnmatchedCheckoutGraceHours
            : draftLab.lisUnmatchedCheckoutGraceHours,
      };
      setDraftLab(savedLab);
      setOpen(false);
      showSuccess(tc("saved"));
    } else {
      showApiError({ error: tc("saveFailed") });
    }
  }

  function presetLabel(code: ClinicPresetCode) {
    const key = PRESET_LABEL_KEY[code];
    return key ? t(key) : code;
  }

  function onOff(value: boolean) {
    return value ? t("settingOn") : t("settingOff");
  }

  function paidPlacementLabel(mode: "AUTO" | "DAY_MANUAL" | "DAY_TIME_MANUAL") {
    if (mode === "DAY_MANUAL") return t("clinicPaidPlacementDayManual");
    if (mode === "DAY_TIME_MANUAL") return t("clinicPaidPlacementDayTimeManual");
    return t("clinicPaidPlacementAuto");
  }

  function openEditor() {
    setDraft(clinicName);
    setDraftPresets(enabledPresets);
    setDraftCard(revertEditorSlice(cardLimits));
    setDraftWork(revertEditorSlice(workHours));
    setDraftSched(revertEditorSlice(schedDefaults));
    setDraftLaneGate(revertEditorSlice(laneGate));
    setOpen(true);
  }

  function closeEditor() {
    setDraft(clinicName);
    setDraftPresets(enabledPresets);
    setDraftCard(revertEditorSlice(cardLimits));
    setDraftWork(revertEditorSlice(workHours));
    setDraftSched(revertEditorSlice(schedDefaults));
    setDraftLaneGate(revertEditorSlice(laneGate));
    setOpen(false);
  }

  const showTable = TABLE_CHIPS.has(chip);

  return (
    <>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        actions={
          <Link href="/" className={SECONDARY_BUTTON_CLASS}>
            ← {tNav("home")}
          </Link>
        }
      />
      <FilterChips
        ariaLabel={t("settingsChips")}
        value={chip}
        onChange={selectChip}
        alwaysVisibleIds={[...SETTINGS_CHIPS]}
        items={[
          { id: "clinic", label: t("chipClinic") },
          { id: "procedures", label: t("chipProcedures") },
          { id: "labs", label: t("chipLabs") },
          { id: "money", label: t("chipMoney") },
          { id: "card", label: t("chipCard") },
          { id: "print", label: t("chipPrint") },
          { id: "system", label: t("chipSystem") },
        ]}
      />
      {chip === "labs" ? (
        <div className="mt-4 space-y-4">
        <div className={`${CARD_CONTAINER_CLASS} space-y-4 p-4`}>
          <h2 className="text-base font-semibold">{t("labPolicyTitle")}</h2>
          <p className={`text-[0.8125rem] ${TEXT_MUTED_CLASS}`}>{t("labPolicyHint")}</p>
          <div className={FORM_STACK_CLASS}>
            <Field
              label={t("labStabilityDefaultHours")}
              hint={t("labStabilityDefaultHoursHint")}
              preset="count"
              type="number"
              min={0}
              max={720}
              value={String(draftLab.labStabilityDefaultHours)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  labStabilityDefaultHours: Number.isFinite(n) ? n : p.labStabilityDefaultHours,
                }));
              }}
            />
            <label className={`flex items-center gap-2 text-sm ${MODAL_FIELD_LABEL_CLASS}`}>
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={draftLab.labAutoPublishDefault}
                onChange={(e) =>
                  setDraftLab((p) => ({ ...p, labAutoPublishDefault: e.target.checked }))
                }
              />
              {t("labAutoPublishDefault")}
            </label>
            <Field
              label={t("labUnreleasedArchiveDays")}
              hint={t("labUnreleasedArchiveDaysHint")}
              preset="count"
              type="number"
              min={1}
              max={365}
              value={String(draftLab.labUnreleasedArchiveDays)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  labUnreleasedArchiveDays: Number.isFinite(n) ? n : p.labUnreleasedArchiveDays,
                }));
              }}
            />
            <Field
              label={t("lisUnmatchedAutoArchiveDays")}
              preset="count"
              type="number"
              min={1}
              max={365}
              value={String(draftLab.lisUnmatchedAutoArchiveDays)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedAutoArchiveDays: Number.isFinite(n) ? n : p.lisUnmatchedAutoArchiveDays,
                }));
              }}
            />
            <Field
              label={t("lisUnmatchedRetentionDays")}
              preset="count"
              type="number"
              min={1}
              max={365}
              value={String(draftLab.lisUnmatchedRetentionDays)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedRetentionDays: Number.isFinite(n) ? n : p.lisUnmatchedRetentionDays,
                }));
              }}
            />
            <Field
              label={t("lisUnmatchedHighlightHours")}
              preset="count"
              type="number"
              min={1}
              max={168}
              value={String(draftLab.lisUnmatchedHighlightHours)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedHighlightHours: Number.isFinite(n) ? n : p.lisUnmatchedHighlightHours,
                }));
              }}
            />
            <Field
              label={t("lisUnmatchedAutoArchiveHours")}
              hint={t("lisUnmatchedAutoArchiveHoursHint")}
              preset="count"
              type="number"
              min={1}
              max={720}
              value={String(draftLab.lisUnmatchedAutoArchiveHours)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedAutoArchiveHours: Number.isFinite(n) ? n : p.lisUnmatchedAutoArchiveHours,
                }));
              }}
            />
            <Field
              label={t("lisUnmatchedLocalRetentionDays")}
              hint={t("lisUnmatchedLocalRetentionDaysHint")}
              preset="count"
              type="number"
              min={1}
              max={365}
              value={String(draftLab.lisUnmatchedLocalRetentionDays)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedLocalRetentionDays: Number.isFinite(n)
                    ? n
                    : p.lisUnmatchedLocalRetentionDays,
                }));
              }}
            />
            <label className={`flex items-center gap-2 text-sm ${MODAL_FIELD_LABEL_CLASS}`}>
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={draftLab.lisUnmatchedArchiveOnCheckout}
                onChange={(e) =>
                  setDraftLab((p) => ({ ...p, lisUnmatchedArchiveOnCheckout: e.target.checked }))
                }
              />
              {t("lisUnmatchedArchiveOnCheckout")}
            </label>
            <Field
              label={t("lisUnmatchedCheckoutGraceHours")}
              hint={t("lisUnmatchedCheckoutGraceHoursHint")}
              preset="count"
              type="number"
              min={0}
              max={168}
              value={String(draftLab.lisUnmatchedCheckoutGraceHours)}
              onChange={(e) => {
                const n = Number(e.target.value);
                setDraftLab((p) => ({
                  ...p,
                  lisUnmatchedCheckoutGraceHours: Number.isFinite(n)
                    ? n
                    : p.lisUnmatchedCheckoutGraceHours,
                }));
              }}
            />
            <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void save()}>
              {tc("save")}
            </button>
          </div>
        </div>
          <PrintSettingsPanel part="signers" />
        </div>
      ) : null}
      {chip === "print" ? (
        <div className="mt-4">
          <PrintSettingsPanel part="brand" />
        </div>
      ) : null}
      {chip === "system" ? (
        <div className="mt-4 space-y-4">
          <NoShowDayCloseCard />
          <AuditExemptPanel />
        </div>
      ) : null}
      {showTable ? (
        <div className="mt-4 space-y-4">
      <table className={`${CARD_CONTAINER_CLASS} w-full text-left text-sm`}>
        <thead>
          <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
            <th className={DATA_TABLE_TH_LEFT_CLASS}>{tc("field")}</th>
            <th className={DATA_TABLE_TH_LEFT_CLASS}>{tc("value")}</th>
            <th className={`${DATA_TABLE_TH_LEFT_CLASS} text-right`}>
              <button
                type="button"
                className={TABLE_ROW_ICON_BTN_CLASS}
                aria-label={tc("edit")}
                onClick={openEditor}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {chip === "clinic" ? (
            <>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("clinicName")}</td>
                <td className="p-3">{clinicName}</td>
              </tr>
              <tr>
                <td className="p-3 font-medium">{t("enabledPresets")}</td>
                <td className="p-3">{enabledPresets.map((code) => presetLabel(code)).join(", ")}</td>
              </tr>
            </>
          ) : null}
          {chip === "procedures" ? (
            <>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("schedulingSlotMinutes")}</td>
                <td className="p-3">{schedDefaults.schedulingSlotMinutes} min</td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("defaultProcedureGapMinutes")}</td>
                <td className="p-3">{schedDefaults.defaultProcedureGapMinutes} min</td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("defaultAppointmentSlotMinutes")}</td>
                <td className="p-3">{schedDefaults.defaultAppointmentSlotMinutes} min</td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("procedureCheckInMode")}</td>
                <td className="p-3">{schedDefaults.procedureCheckInMode}</td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("procedureCheckInWindow")}</td>
                <td className="p-3">
                  {schedDefaults.procedureCheckInWindow === "SAME_DAY"
                    ? t("procedureCheckInWindowSameDay")
                    : t("procedureCheckInWindowStrict")}
                </td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("receptionProcedureCheckIn")}</td>
                <td className="p-3">{onOff(schedDefaults.receptionProcedureCheckIn)}</td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("programSchedulingMode")}</td>
                <td className="p-3">
                  {schedDefaults.programSchedulingMode === "ON_CHECKIN"
                    ? t("programSchedulingModeOnCheckin")
                    : t("programSchedulingModeAfterCheckup")}
                </td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("packageAssignSeatingBudgetSeconds")}</td>
                <td className="p-3">{Math.round(schedDefaults.packageAssignSeatingBudgetMs / 1000)} s</td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("extraProcedureRoute")}</td>
                <td className="p-3">
                  {schedDefaults.extraProcedureRoute === "HOLD_UNTIL_PAY"
                    ? t("extraProcedureRouteHold")
                    : t("extraProcedureRouteShow")}
                </td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("clinicPaidPlacementMode")}</td>
                <td className="p-3">{paidPlacementLabel(schedDefaults.paidPlacementMode)}</td>
              </tr>
              <tr>
                <td className="p-3 font-medium">{t("laneGate")}</td>
                <td className="p-3">
                  {(["procedures", "labs", "visits"] as LaneId[]).map((lane) => (
                    <div key={lane}>
                      {t(`lane_${lane}`)}: {t("laneFact_anamnesis")} {onOff(laneGate[lane].anamnesis)}
                      {" · "}
                      {t("laneFact_complaints")} {onOff(laneGate[lane].complaints)}
                      {" · "}
                      {t("laneFact_diagnoses")} {onOff(laneGate[lane].diagnoses)}
                    </div>
                  ))}
                </td>
              </tr>
            </>
          ) : null}
          {chip === "money" ? (
            <>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("hotelFolioRevenueCode")}</td>
                <td className="p-3">{schedDefaults.hotelFolioRevenueCode || "—"}</td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("doctorBonusPercentInHouse")}</td>
                <td className="p-3">{schedDefaults.doctorBonusPercentInHouse}%</td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("doctorBonusPercentWalkIn")}</td>
                <td className="p-3">{schedDefaults.doctorBonusPercentWalkIn}%</td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("paidVisitSection")}</td>
                <td className="p-3">
                  {schedDefaults.paidVisitValidityDays} ·{" "}
                  {schedDefaults.paidVisitDefaultMode === "SINGLE_VISIT_WINDOW"
                    ? t("paidVisitModeSingle")
                    : t("paidVisitModeUnlimited")}
                </td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("noShowKeepsCharge")}</td>
                <td className="p-3">{onOff(schedDefaults.noShowKeepsCharge)}</td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("noShowBurnsQuota")}</td>
                <td className="p-3">{onOff(schedDefaults.noShowBurnsQuota)}</td>
              </tr>
              <tr className="border-b border-[#D5DADF]">
                <td className="p-3 font-medium">{t("capacityWarnPct")}</td>
                <td className="p-3">{schedDefaults.capacityWarnPct}%</td>
              </tr>
              <tr>
                <td className="p-3 font-medium">{t("capacityCriticalPct")}</td>
                <td className="p-3">{schedDefaults.capacityCriticalPct}%</td>
              </tr>
            </>
          ) : null}
          {chip === "card" ? (
            <>
              {CARD_LIMIT_FIELDS.map((field) => (
                <tr key={field.key} className="border-b border-[#D5DADF]">
                  <td className="p-3 font-medium">{t(field.labelKey)}</td>
                  <td className="p-3">{cardLimits[field.key]}</td>
                </tr>
              ))}
              <tr>
                <td className="p-3 font-medium">{t("patientCardArchiveShowNonExecuted")}</td>
                <td className="p-3">{onOff(schedDefaults.patientCardArchiveShowNonExecuted)}</td>
              </tr>
            </>
          ) : null}
        </tbody>
      </table>
      {chip === "procedures" ? (
        <>
          <section className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
            <h2 className="text-base font-semibold">{t("relatedSettingsTitle")}</h2>
            <div className="flex flex-wrap gap-2">
              <Link href="/admin/procedure-rules" className={SECONDARY_BUTTON_CLASS}>
                {t("openProcedureRules")}
              </Link>
              <Link href="/admin/working-hours" className={SECONDARY_BUTTON_CLASS}>
                {t("openWorkingHours")}
              </Link>
            </div>
            <p className={`text-[0.8125rem] ${TEXT_MUTED_CLASS}`}>{t("workingHoursMovedHint")}</p>
            <p className={`text-[0.8125rem] ${TEXT_MUTED_CLASS}`}>{t("daySeriesMovedHint")}</p>
          </section>
          <GroupHoldPanel />
        </>
      ) : null}
      {chip === "money" ? (
        <section className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
          <h2 className="text-base font-semibold">{t("relatedSettingsTitle")}</h2>
          <Link href="/reports/bonus" className={SECONDARY_BUTTON_CLASS}>
            {t("openBonusSettings")}
          </Link>
          <p className={`text-[0.8125rem] ${TEXT_MUTED_CLASS}`}>{t("bonusSettingsHint")}</p>
        </section>
      ) : null}
        </div>
      ) : null}
      <ModalShell open={open} title={t(settingsModalTitleKey(chip))} onClose={closeEditor}>
        <div className={FORM_STACK_CLASS}>
          {chip === "clinic" ? (
          <>
          <Field
            label={t("clinicName")}
            preset="shortText"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <fieldset className="space-y-2 text-[0.8125rem]">
            <legend className={MODAL_FIELD_LABEL_CLASS}>{t("enabledPresets")}</legend>
            {ALL_CLINIC_PRESETS.map((code) => (
              <label key={code} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className={MODAL_CHECKBOX_CLASS}
                  checked={draftPresets.includes(code)}
                  onChange={() => togglePreset(code)}
                />
                {presetLabel(code)}
              </label>
            ))}
          </fieldset>
          </>
          ) : null}
          {chip === "money" ? (
          <>
          {revenueNotice ? <p className="text-sm text-[#B7950B]">{revenueNotice}</p> : null}
          <label className="flex flex-col gap-1 text-[0.8125rem]">
            <span className="text-sm opacity-80">{t("consumableDeliveryMode")}</span>
            <select
              value={deliveryMode}
              onChange={(e) => {
                const next = e.target.value as "AUTO" | "NIGHT_AUDIT" | "DIRECT";
                setDeliveryMode(next);
                void fetch("/api/admin/consumable-delivery", {
                  method: "PUT",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ mode: next }),
                });
              }}
              className="w-56 rounded border px-2 py-1"
            >
              <option value="AUTO">{t("consumableDeliveryAuto")}</option>
              <option value="NIGHT_AUDIT">{t("consumableDeliveryNightAudit")}</option>
              <option value="DIRECT">{t("consumableDeliveryDirect")}</option>
            </select>
            <span className="text-xs opacity-70">{t("consumableDeliveryHint")}</span>
          </label>
          <CatalogField
            kind="SEARCHABLE"
            label={t("hotelFolioRevenueCode")}
            options={revenueOptions}
            value={draftSched.hotelFolioRevenueCode}
            onChange={(v) =>
              setDraftSched((prev) => ({
                ...prev,
                hotelFolioRevenueCode: String(v ?? "").trim(),
              }))
            }
          />
          </>
          ) : null}
          {chip === "procedures" ? (
          <>
          <Field
            label={t("packageAssignSeatingBudgetSeconds")}
            hint={t("packageAssignSeatingBudgetSecondsHint")}
            preset="count"
            type="number"
            min={10}
            max={120}
            value={Math.round(draftSched.packageAssignSeatingBudgetMs / 1000)}
            onChange={(e) => {
              const seconds = Number(e.target.value);
              const ms = Number.isFinite(seconds) ? Math.min(120, Math.max(10, seconds)) * 1000 : draftSched.packageAssignSeatingBudgetMs;
              setDraftSched((prev) => ({ ...prev, packageAssignSeatingBudgetMs: ms }));
            }}
          />
          <Field
            label={t("schedulingSlotMinutes")}
            preset="count"
            type="number"
            min={1}
            max={60}
            value={draftSched.schedulingSlotMinutes}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                schedulingSlotMinutes: Number(e.target.value) || prev.schedulingSlotMinutes,
              }))
            }
          />
          <Field
            label={t("defaultProcedureGapMinutes")}
            preset="count"
            type="number"
            min={0}
            max={240}
            value={draftSched.defaultProcedureGapMinutes}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                defaultProcedureGapMinutes: Number(e.target.value) || prev.defaultProcedureGapMinutes,
              }))
            }
          />
          <Field
            label={t("defaultAppointmentSlotMinutes")}
            preset="count"
            type="number"
            min={5}
            max={120}
            value={draftSched.defaultAppointmentSlotMinutes}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                defaultAppointmentSlotMinutes:
                  Number(e.target.value) || prev.defaultAppointmentSlotMinutes,
              }))
            }
          />
          <label className="flex flex-col gap-1 text-[0.8125rem]">
            <span className="text-sm opacity-80">{t("procedureCheckInMode")}</span>
            <select
              value={draftSched.procedureCheckInMode}
              onChange={(e) =>
                setDraftSched((prev) => ({
                  ...prev,
                  procedureCheckInMode: e.target.value as
                    | "QR"
                    | "CODE"
                    | "MANUAL",
                }))
              }
              className="w-56 rounded border px-2 py-1"
            >
              <option value="QR">QR</option>
              <option value="CODE">CODE</option>
              <option value="MANUAL">MANUAL</option>
            </select>
          </label>
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("procedureCheckInWindow")}
            hint={t("procedureCheckInWindowHint")}
            value={draftSched.procedureCheckInWindow}
            emptyLabel={null}
            options={[
              { value: "STRICT", label: t("procedureCheckInWindowStrict") },
              { value: "SAME_DAY", label: t("procedureCheckInWindowSameDay") },
            ]}
            onChange={(next) => {
              const value = Array.isArray(next) ? next[0] : next;
              setDraftSched((prev) => ({
                ...prev,
                procedureCheckInWindow: value === "SAME_DAY" ? "SAME_DAY" : "STRICT",
              }));
            }}
          />
          {draftSched.procedureCheckInWindow === "SAME_DAY" ? (
            <DatePicker
              label={t("procedureCheckInSameDayUntil")}
              hint={t("procedureCheckInSameDayUntilHint")}
              value={draftSched.procedureCheckInSameDayUntil}
              onChange={(iso) =>
                setDraftSched((prev) => ({
                  ...prev,
                  procedureCheckInSameDayUntil: iso,
                }))
              }
              placeholder={tc("datePlaceholder")}
              openCalendarLabel={tc("openCalendar")}
            />
          ) : null}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draftSched.receptionProcedureCheckIn}
              onChange={(e) =>
                setDraftSched((prev) => ({
                  ...prev,
                  receptionProcedureCheckIn: e.target.checked,
                }))
              }
            />
            <span>
              {t("receptionProcedureCheckIn")}
              <span className={`ml-1 block text-xs ${TEXT_MUTED_CLASS}`}>
                {t("receptionProcedureCheckInHint")}
              </span>
            </span>
          </label>
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("extraProcedureRoute")}
            hint={t("extraProcedureRouteHint")}
            value={draftSched.extraProcedureRoute}
            emptyLabel={null}
            options={[
              { value: "PLAN_BEFORE_PAY", label: t("extraProcedureRouteShow") },
              { value: "HOLD_UNTIL_PAY", label: t("extraProcedureRouteHold") },
            ]}
            onChange={(next) => {
              const value = Array.isArray(next) ? next[0] : next;
              setDraftSched((prev) => ({
                ...prev,
                extraProcedureRoute: value === "HOLD_UNTIL_PAY" ? "HOLD_UNTIL_PAY" : "PLAN_BEFORE_PAY",
              }));
            }}
          />
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("clinicPaidPlacementMode")}
            hint={t("clinicPaidPlacementModeHint")}
            value={draftSched.paidPlacementMode}
            emptyLabel={null}
            options={[
              { value: "AUTO", label: t("clinicPaidPlacementAuto") },
              { value: "DAY_MANUAL", label: t("clinicPaidPlacementDayManual") },
              { value: "DAY_TIME_MANUAL", label: t("clinicPaidPlacementDayTimeManual") },
            ]}
            onChange={(next) => {
              const value = Array.isArray(next) ? next[0] : next;
              const mode =
                value === "DAY_MANUAL" || value === "DAY_TIME_MANUAL" ? value : "AUTO";
              setDraftSched((prev) => ({ ...prev, paidPlacementMode: mode }));
            }}
          />
          {settingsFieldChip("laneGate") === "procedures" ? (
          <div className="text-sm">
            <p className="mb-2 font-medium">{t("laneGate")}</p>
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th />
                  {(["anamnesis", "complaints", "diagnoses"] as const).map((fact) => (
                    <th key={fact} className="px-2 text-left font-medium">{t(`laneFact_${fact}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(["procedures", "labs", "visits"] as LaneId[]).map((lane) => (
                  <tr key={lane}>
                    <td className="py-1 pr-2">{t(`lane_${lane}`)}</td>
                    {(["anamnesis", "complaints", "diagnoses"] as const).map((fact) => (
                      <td key={fact} className="px-2">
                        <input
                          type="checkbox"
                          className={MODAL_CHECKBOX_CLASS}
                          checked={draftLaneGate[lane][fact]}
                          onChange={(e) =>
                            setDraftLaneGate((prev) => ({
                              ...prev,
                              [lane]: { ...prev[lane], [fact]: e.target.checked },
                            }))
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          ) : null}
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("programSchedulingMode")}
            value={draftSched.programSchedulingMode}
            emptyLabel={null}
            options={[
              {
                value: "AFTER_CHECKUP",
                label: t("programSchedulingModeAfterCheckup"),
              },
              {
                value: "ON_CHECKIN",
                label: t("programSchedulingModeOnCheckin"),
              },
            ]}
            onChange={(next) => {
              const v = Array.isArray(next) ? next[0] : next;
              setDraftSched((prev) => ({
                ...prev,
                programSchedulingMode:
                  v === "ON_CHECKIN" ? "ON_CHECKIN" : "AFTER_CHECKUP",
              }));
            }}
          />
          </>
          ) : null}
          {chip === "money" ? (
          <>
          <Field
            label={t("doctorBonusPercentInHouse")}
            preset="count"
            type="number"
            min={0}
            max={100}
            step="0.1"
            value={draftSched.doctorBonusPercentInHouse}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                doctorBonusPercentInHouse: Number(e.target.value) || 0,
              }))
            }
          />
          <Field
            label={t("doctorBonusPercentWalkIn")}
            preset="count"
            type="number"
            min={0}
            max={100}
            step="0.1"
            value={draftSched.doctorBonusPercentWalkIn}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                doctorBonusPercentWalkIn: Number(e.target.value) || 0,
              }))
            }
          />
          <p className="pt-2 text-sm font-medium">{t("paidVisitSection")}</p>
          <Field
            label={t("paidVisitValidityDays")}
            preset="count"
            type="number"
            min={1}
            max={365}
            value={draftSched.paidVisitValidityDays}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                paidVisitValidityDays: Math.min(365, Math.max(1, Number(e.target.value) || 30)),
              }))
            }
          />
          <FieldSelect
            preset="selectWide"
            label={t("paidVisitDefaultMode")}
            value={draftSched.paidVisitDefaultMode}
            onChange={(e) =>
              setDraftSched((prev) => ({
                ...prev,
                paidVisitDefaultMode:
                  e.target.value === "SINGLE_VISIT_WINDOW"
                    ? "SINGLE_VISIT_WINDOW"
                    : "UNLIMITED_WINDOW",
              }))
            }
          >
            <option value="UNLIMITED_WINDOW">{t("paidVisitModeUnlimited")}</option>
            <option value="SINGLE_VISIT_WINDOW">{t("paidVisitModeSingle")}</option>
          </FieldSelect>
          {settingsFieldChip("noShowKeepsCharge") === "money" ? (
            <>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className={MODAL_CHECKBOX_CLASS}
              checked={draftSched.noShowKeepsCharge}
              onChange={(e) =>
                setDraftSched((prev) => ({ ...prev, noShowKeepsCharge: e.target.checked }))
              }
            />
            {t("noShowKeepsCharge")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className={MODAL_CHECKBOX_CLASS}
              checked={draftSched.noShowBurnsQuota}
              onChange={(e) =>
                setDraftSched((prev) => ({ ...prev, noShowBurnsQuota: e.target.checked }))
              }
            />
            {t("noShowBurnsQuota")}
          </label>
            </>
          ) : null}
          {settingsFieldChip("capacityWarnPct") === "money" ? (
          <div className="space-y-3 rounded-lg border border-[#D5DADF] p-3">
            <p className="text-sm font-medium">{t("capacityThresholdsTitle")}</p>
            <p className={`text-xs ${TEXT_MUTED_CLASS}`}>{t("capacityThresholdsHint")}</p>
            <Field
              label={t("capacityWarnPct")}
              preset="count"
              type="number"
              min={0}
              max={100}
              value={String(draftSched.capacityWarnPct)}
              onChange={(e) =>
                setDraftSched((prev) => ({
                  ...prev,
                  capacityWarnPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                }))
              }
            />
            <Field
              label={t("capacityCriticalPct")}
              preset="count"
              type="number"
              min={0}
              max={100}
              value={String(draftSched.capacityCriticalPct)}
              onChange={(e) =>
                setDraftSched((prev) => ({
                  ...prev,
                  capacityCriticalPct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                }))
              }
            />
            <Field
              label={t("capacityProcsPerGuestWeek")}
              preset="count"
              type="number"
              min={1}
              max={40}
              value={String(draftSched.capacityProcsPerGuestWeek)}
              onChange={(e) =>
                setDraftSched((prev) => ({
                  ...prev,
                  capacityProcsPerGuestWeek: Math.min(
                    40,
                    Math.max(1, Math.floor(Number(e.target.value) || 8)),
                  ),
                }))
              }
            />
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("capacityGuestEqMode")}
              hint={t("capacityGuestEqModeHint")}
              value={draftSched.capacityGuestEqMode}
              emptyLabel={null}
              options={[
                { value: "off", label: t("capacityGuestEqModeOff") },
                { value: "warn", label: t("capacityGuestEqModeWarn") },
                { value: "block", label: t("capacityGuestEqModeBlock") },
              ]}
              onChange={(next) => {
                const value = Array.isArray(next) ? next[0] : next;
                setDraftSched((prev) => ({
                  ...prev,
                  capacityGuestEqMode: parseGuestEqModeUi(value),
                }));
              }}
            />
            {draftSched.capacityGuestEqMode !== "off" ? (
              <>
                <Field
                  label={t("capacityGuestWarnEq")}
                  preset="count"
                  type="number"
                  min={1}
                  max={10000}
                  value={
                    draftSched.capacityGuestWarnEq == null
                      ? ""
                      : String(draftSched.capacityGuestWarnEq)
                  }
                  onChange={(e) =>
                    setDraftSched((prev) => ({
                      ...prev,
                      capacityGuestWarnEq: parseOptionalEq(e.target.value),
                    }))
                  }
                />
                <Field
                  label={t("capacityGuestCriticalEq")}
                  preset="count"
                  type="number"
                  min={1}
                  max={10000}
                  value={
                    draftSched.capacityGuestCriticalEq == null
                      ? ""
                      : String(draftSched.capacityGuestCriticalEq)
                  }
                  onChange={(e) =>
                    setDraftSched((prev) => ({
                      ...prev,
                      capacityGuestCriticalEq: parseOptionalEq(e.target.value),
                    }))
                  }
                />
              </>
            ) : null}
          </div>
          ) : null}
          </>
          ) : null}
          {chip === "card" ? (
          <fieldset className="grid gap-3 text-[0.8125rem] sm:grid-cols-2">
            <legend className={`${MODAL_FIELD_LABEL_CLASS} sm:col-span-2`}>{t("cardLimitsTitle")}</legend>
            {CARD_LIMIT_FIELDS.map((field) => (
              <Field
                key={field.key}
                label={t(field.labelKey)}
                preset="count"
                type="number"
                min={field.min}
                max={field.max}
                value={draftCard[field.key]}
                onChange={(e) =>
                  setDraftCard((prev) => ({
                    ...prev,
                    [field.key]: Number(e.target.value) || prev[field.key],
                  }))
                }
              />
            ))}
            {settingsFieldChip("patientCardArchiveShowNonExecuted") === "card" ? (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={draftSched.patientCardArchiveShowNonExecuted}
                onChange={(e) =>
                  setDraftSched((prev) => ({
                    ...prev,
                    patientCardArchiveShowNonExecuted: e.target.checked,
                  }))
                }
              />
              <span>
                {t("patientCardArchiveShowNonExecuted")}
                <span className={`ml-1 block text-xs ${TEXT_MUTED_CLASS}`}>
                  {t("patientCardArchiveShowNonExecutedHint")}
                </span>
              </span>
            </label>
            ) : null}
          </fieldset>
          ) : null}
        </div>
        <ModalFooter onCancel={closeEditor} onSubmit={() => void save()} submitLabel={tc("save")} />
      </ModalShell>
    </>
  );
}
