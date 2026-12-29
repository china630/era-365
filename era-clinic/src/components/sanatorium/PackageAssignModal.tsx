"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useClinicAuth } from "@/hooks/useClinicAuth";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { MIN_CONTRAINDICATION_OVERRIDE_REASON } from "@/domain/sanatorium/package-assign-limits";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import {
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TABLE_ROW_ICON_BTN_CLASS,
  TEXT_MUTED_CLASS,
  MODAL_INPUT_CLASS,
  CARD_CONTAINER_CLASS,
  CatalogField,
  DatePicker,
  showApiError,
  showSuccess,
  showWarning,
} from "@era/satellite-kit/ui";
import { ChevronDown, Info, Minus, Plus, Trash2 } from "lucide-react";

/** Near-viewport package card. Published kit UI barrel does not export this yet. */
const MODAL_FULL_FILL_CLASS =
  "max-w-[min(99vw,1680px)] w-full !min-h-[min(92vh,56rem)] h-[min(92vh,56rem)] max-h-[96vh]";
import {
  STAY_PLAN_DONE_RING_CLASS,
  STAY_PLAN_MONEY_DOT_CLASS,
} from "@/components/sanatorium/stay-plan-mark-tone";
import {
  PhysioSiteChips,
  type PhysioCatalogListItem,
  type PhysioCatalogSite,
  type PhysioChipsValue,
} from "@/components/physio/PhysioSiteChips";
import { buildPhysioChipsLabels } from "@/components/physio/physio-chips-labels";
import { inferPhysioTypeGate, siteCodeForNaftalanFill } from "@/domain/physio/physio-type-gate";
import {
  isDayBlockParamLine,
  paramsLabelFromPhysio,
  stripLatinParamEcho,
} from "@/components/physio/physio-params-label";
import {
  normalizeAssignGateBlock,
  packageAssignBlockText,
  packageAssignScopeOrGateText,
} from "@/lib/package-assign-block";
import {
  buildPackageAssignPlacedLines,
  formatPackageAssignMissLines,
  formatAssignDayVerdicts,
  isPackageAssignNoonHold,
  readAssignDayVerdicts,
  toastPackageAssignOutcome,
  type AssignDayVerdict,
  type AssignToastLine,
  type AssignToastMiss,
} from "@/lib/package-assign-toasts";
import { mergeUnseatedLedgerMisses } from "@/lib/package-assign-unseated-ledger";
import {
  formatPlacedLaterWarningLines,
  readPlacedLaterWarnings,
} from "@/lib/placed-later-warnings";
import {
  bathTransferEnvelope,
  isBathTransferQuota,
  isReplaceableQuotaLine,
  bathTransferSku,
  parseTransferQuota,
} from "@/domain/sanatorium/package-assign-quota";
import {
  lanePlusStep,
  planPackageAdd,
  recoverQuotaRemainingDraft,
  resolveSkuPackageQuota,
} from "@/domain/sanatorium/package-quota-remaining";
import { formatQuotaRemainingError, readQuotaRemainingLines } from "@/lib/quota-remaining-message";
import {
  assignFormSlotOpen,
  cancelAssignFormSlot,
  linesForPackageSave,
  openAssignFormSlot,
  packageAssignDraftAfterCommit,
} from "@/domain/sanatorium/package-assign-save-lines";
import { StayDayGrid } from "@/components/sanatorium/StayDayGrid";
import { isCheckoutMorningSoftEligible } from "@/domain/sanatorium/checkout-morning";
import {
  type CheckoutMorningStayCapCtx,
  checkoutMorningGrossSlotMax,
  resolveCheckoutMorningDurationMin,
} from "@/domain/sanatorium/checkout-morning-stay-cap.pure";
import { stayWindowDays } from "@/domain/sanatorium/stay-day-axis";
import type { StayPlan } from "@/domain/sanatorium/package-assign.service";
import {
  canAddOneStaySeat,
  maxEditableStayGoalQty,
  remainingStayAddsWithDraft,
  resolveStaySeatMax,
} from "@/domain/sanatorium/stay-seat-usage";
import { packageAssignGoalLayers } from "@/domain/planning/package-assign-goal";
import {
  canTrashAssignLane,
  clearExtraDraftForLane,
  cutAllPendingForLane,
  extraCutKey,
  laneMinusDisabled,
  lanePlusDisabled,
  needsFirstPaidExtraConfirm,
} from "@/domain/sanatorium/package-assign-lane-trash";
import { ProcedureLoadMatrixView } from "@/components/sanatorium/ProcedureLoadMatrixView";
import { procedureLoadLevelColor } from "@/domain/planning/procedure-load-matrix";
import {
  AssignSaveOutcomePanel,
  type AssignSaveOutcomeState,
} from "@/components/sanatorium/AssignSaveOutcomePanel";
import { PackageAssignUnseatedLedger } from "@/components/sanatorium/PackageAssignUnseatedLedger";
import type { ProcedureLoadMatrix } from "@/domain/planning/procedure-load-matrix";
import { addBakuDays, bakuDateKey, bakuDateDisplay, bakuHourMinute, todayBakuYmd } from "@/lib/baku-day";
import {
  defaultSaxlaDialogStart,
  formatSaxlaHm,
  parseSaxlaHm,
  saxlaHalfHourStartOptions,
  type SaxlaClinicDay,
} from "@/domain/planning/saxla-dialog-start-default";
import { PackageAssignSeatingOverlay } from "@/components/sanatorium/PackageAssignSeatingOverlay";
import { PACKAGE_ASSIGN_SEATING_BUDGET_MS_DEFAULT } from "@/domain/sanatorium/package-assign-seating-budget-default";
import { mergeDraft, regimeOfAssignRow as regimeOf } from "@/domain/sanatorium/package-assign-draft";
import {
  findAssignedFormMergeTarget,
  packageFormMergedGoal,
  type FormMergeAssignedRow,
} from "@/domain/sanatorium/package-assign-form-merge";
import { mapPackageAssignError } from "@/domain/sanatorium/package-assign-error-i18n";

export type PackageBalanceRow = {
  procedureCode: string;
  procedureName: string;
  quotaTotal: number;
  remaining: number;
  consumed: number;
  inCirculation: number;
  /** PHYSIO_POOL / PARAFFIN_POOL — pick a real SKU, do not assign the pool code. */
  isPool?: boolean;
  /** NAFTALAN_BATH — pick gender SKU when sex unknown. */
  isQuotaAlias?: boolean;
  /** Open SKU picker (pool or unresolved quota alias). */
  needsSkuPicker?: boolean;
  /** False when the block is hidden from the procedure menu. */
  assignable?: boolean;
  /** False when the procedure type is inactive. Pools stay selectable. */
  bookable?: boolean;
  fulfillment?: "PROCEDURE_ORDER" | "LAB_ORDER" | "VISIT";
  procedureOrder?: number;
  isTransfer?: boolean;
  /** Block checkbox. The replace button is hidden when this is false. */
  allowReplace?: boolean;
  transfers?: Array<{ createdAt: string; qty: number; reason: string; fromCode: string }>;
};

export type PackageAssignedAgg = {
  assignBatchId: string | null;
  procedureCode: string;
  procedureName: string;
  qty: number;
  statusKind: "active" | "consumed";
  locked: boolean;
  paramsLabel?: string;
  paramsLines?: string[];
  /** Balance line burned (pool or same as procedureCode). */
  packageQuotaCode?: string | null;
  note?: string;
  physioFields?: Record<string, unknown> | null;
  siteIds?: string[];
  siteApplyMode?: "TURN" | "TOGETHER" | null;
  siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
  regimeKey?: string;
  doneQty?: number;
  /** Seated on plan (cabin or past PROPOSED) — gray circle / package line. */
  seatedQty?: number;
  movableOrderIds?: string[];
  /** Earliest session of this regime — lane sort (matches stay grid createdAt). */
  addedAt?: string;
};

type PoolEligibleSku = { code: string; name: string };

type ExtraDraftLine = {
  key: string;
  procedureCode: string;
  procedureName: string;
  qty: number;
  amountNet: number;
  note: string;
  physioFields?: Record<string, unknown> | null;
  siteIds?: string[];
  siteApplyMode?: "TURN" | "TOGETHER" | null;
  siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
  paramsLabel: string;
};

type PackageBlockReason =
  | "NO_PROGRAM"
  | "NO_PROGRAM_CODE"
  | "NO_ANAMNESIS"
  | "NO_COMPLAINT"
  | "NO_DIAGNOSIS"
  | "NO_CARE_TEAM"
  | "TEMPLATE_NOT_FOUND"
  | "PACKAGE_NIGHTS_BELOW_MIN"
  | "INSTANTIATE_FAILED";

type DraftLine = {
  key: string;
  procedureCode: string;
  procedureName: string;
  qty: number;
  note: string;
  bodyPart?: string | null;
  physioFields?: Record<string, unknown> | null;
  siteIds?: string[];
  siteApplyMode?: "TURN" | "TOGETHER" | null;
  siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
  paramsLabel: string;
  fingerprint: string;
  /** When set, Save burns this pool balance instead of procedureCode. */
  burnPoolCode?: string | null;
};

type Props = {
  open: boolean;
  episodeId: string;
  onClose: () => void;
  onSaved: () => void;
  labels: {
    title: string;
    save: string;
    cancel: string;
    leftMenu: string;
    rightAssigned: string;
    remaining: string;
    qty: string;
    note: string;
    addToDraft: string;
    all: string;
    delete: string;
    consumedLocked: string;
    emptyLeft: string;
    emptyRight: string;
    softWarnPrefix: string;
    replace?: string;
    replaceFrom?: string;
    replaceTo?: string;
    replaceSubmit?: string;
    qtyDown?: string;
    qtyUp?: string;
    checkedInLocked?: string;
    pickPoolSku?: string;
  };
};

/**
 * Qty draft must not survive F5 / reopen via sessionStorage (zombie 13 while
 * toast “ən çox 1”). Keys are only cleared — never restored for package/extra qty.
 * Legacy v2 + pre-v2 keys wiped on open/discard/Saxla.
 */
function packageAssignDraftKey(episodeId: string): string {
  return `era-clinic:package-assign-draft:v2:${episodeId}`;
}

function packageAssignDraftKeyLegacy(episodeId: string): string {
  return `era-clinic:package-assign-draft:${episodeId}`;
}

function clearPackageAssignDraft(episodeId: string): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(packageAssignDraftKey(episodeId));
    sessionStorage.removeItem(packageAssignDraftKeyLegacy(episodeId));
  } catch {
    /* ignore */
  }
}

const EMPTY_PHYSIO: PhysioChipsValue = {
  needsSite: false,
  physioOrderFields: [],
  allowedSiteCodes: [],
  forceSiteTogether: false,
  hideSitePicker: false,
  sitesHintKey: null,
  siteIds: [],
  siteApplyMode: null,
  siteLaterality: {},
  physioFields: {},
  note: null,
};

function fingerprintFromPhysio(p: PhysioChipsValue): string {
  return JSON.stringify({
    note: p.note ?? "",
    siteApplyMode: p.siteApplyMode ?? "",
    physioFields: p.physioFields ?? {},
    siteIds: [...(p.siteIds ?? [])].sort(),
    siteLaterality: p.siteLaterality ?? {},
  });
}

function gateToPhysio(code: string, name: string, note = ""): PhysioChipsValue {
  const gate = inferPhysioTypeGate(code, name);
  return {
    ...EMPTY_PHYSIO,
    needsSite: gate.needsSite,
    physioOrderFields: gate.fields,
    allowedSiteCodes: gate.allowedSiteCodes,
    forceSiteTogether: gate.forceSiteTogether,
    hideSitePicker: gate.hideSitePicker,
    sitesHintKey: gate.sitesHintKey,
    siteApplyMode: gate.forceSiteTogether ? "TOGETHER" : null,
    physioFields: gate.hideSitePicker ? { naftalanFill: "TAM" } : {},
    note: note || null,
  };
}

function assignedKey(row: PackageAssignedAgg): string {
  return `${row.procedureCode}|${row.packageQuotaCode ?? ""}|${row.regimeKey ?? ""}`;
}

function paramLinesOf(label?: string, lines?: string[]): string[] {
  const raw = lines && lines.length
    ? lines
    : label?.trim()
      ? label.split(" · ").map((s) => s.trim()).filter(Boolean)
      : [];
  return raw
    .map((line) => stripLatinParamEcho(line))
    .filter((line) => line && !isDayBlockParamLine(line));
}

function draftMatchesAssigned(
  d: DraftLine,
  row: PackageAssignedAgg,
  rowQuota = row.packageQuotaCode || row.procedureCode,
): boolean {
  const quota = d.burnPoolCode || d.procedureCode;
  return d.procedureCode === row.procedureCode && quota === rowQuota && regimeOf(d) === regimeOf(row);
}

export function PackageAssignModal({
  open,
  episodeId,
  onClose,
  onSaved,
  labels,
}: Props) {
  const locale = useLocale();
  const tPhysio = useTranslations("patientCard");
  const tContraParts = useTranslations("contraindications.parts");
  const tc = useTranslations("common");
  const { auth } = useClinicAuth();
  const canOverrideContra =
    auth?.isPlatformSuperAdmin === true ||
    (auth?.permissions.includes(CLINIC_PERMISSION.API_CONTRAINDICATION_OVERRIDE) ?? false);
  const physioLabels = useMemo(() => buildPhysioChipsLabels(tPhysio), [tPhysio]);
  const cancelLabel =
    labels.cancel && !labels.cancel.includes(".") ? labels.cancel : tc("cancel");
  const [balances, setBalances] = useState<PackageBalanceRow[]>([]);
  const [assigned, setAssigned] = useState<PackageAssignedAgg[]>([]);
  const [poolEligible, setPoolEligible] = useState<Record<string, PoolEligibleSku[]>>({});
  const [draft, setDraft] = useState<DraftLine[]>([]);
  const [formCode, setFormCode] = useState<string | null>(null);
  const [formBurnPool, setFormBurnPool] = useState<string | null>(null);
  const [formQty, setFormQty] = useState(1);
  const [formPhysio, setFormPhysio] = useState<PhysioChipsValue>(EMPTY_PHYSIO);
  const [sexBlockedCodes, setSexBlockedCodes] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  /** Sync lock — React busy state alone can miss a double-click before re-render. */
  const saveLockRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const contraReasonRef = useRef("");
  const [contraAsk, setContraAsk] = useState<{
    hits: Array<{ procedureCode: string; procedureName: string; bodyParts: string[] }>;
    reason: string;
  } | null>(null);
  const [startOpen, setStartOpen] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [startHm, setStartHm] = useState("09:00");
  const [softWarn, setSoftWarn] = useState<string | null>(null);
  const [blockReason, setBlockReason] = useState<PackageBlockReason | null>(null);
  const [formLane, setFormLane] = useState<"package" | "extra" | null>(null);
  const [extraDraft, setExtraDraft] = useState<ExtraDraftLine[]>([]);
  /** Unpaid sessions marked for removal. Saxla drops them from the latest day backward. */
  const [extraPendingCut, setExtraPendingCut] = useState<Record<string, number>>({});
  const [extraPrices, setExtraPrices] = useState<Record<string, number>>({});
  const [extraPending, setExtraPending] = useState<
    Array<{
      id: string;
      procedureCode: string;
      procedureName: string;
      amountNet: number;
      kind?: "procedure" | "lab" | "visit";
      regimeKey?: string;
      scheduledAt?: string;
      physioFields?: Record<string, unknown> | null;
      siteIds?: string[];
      siteApplyMode?: "TURN" | "TOGETHER" | null;
      siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
    }>
  >([]);
  const [paidExtras, setPaidExtras] = useState<
    Array<{
      id: string;
      procedureCode: string;
      procedureName: string;
      amountNet: number;
      regimeKey?: string;
      physioFields?: Record<string, unknown> | null;
      siteIds?: string[];
      siteApplyMode?: "TURN" | "TOGETHER" | null;
      siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
    }>
  >([]);
  const [openDepts, setOpenDepts] = useState<Set<string>>(new Set());
  const [catalogQuery, setCatalogQuery] = useState("");

  const [catalog, setCatalog] = useState<PhysioCatalogSite[]>([]);
  const [programs, setPrograms] = useState<PhysioCatalogListItem[]>([]);
  const [substances, setSubstances] = useState<PhysioCatalogListItem[]>([]);
  const [allCodes, setAllCodes] = useState<
    Array<{ value: string; label: string; departmentName: string }>
  >([]);

  const [replaceOpen, setReplaceOpen] = useState(false);
  const [transferInfoCode, setTransferInfoCode] = useState<string | null>(null);
  const [replaceFrom, setReplaceFrom] = useState("");
  const [replaceTo, setReplaceTo] = useState("");
  const [replaceQty, setReplaceQty] = useState(1);
  const [replaceBatchId, setReplaceBatchId] = useState<string | null>(null);
  const [replaceReason, setReplaceReason] = useState("");
  const [replacePhysio, setReplacePhysio] = useState<PhysioChipsValue>(EMPTY_PHYSIO);
  const [packagePin, setPackagePin] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [checkoutAsk, setCheckoutAsk] = useState<{
    names: string[];
    package: boolean;
    extras: boolean;
  } | null>(null);
  const [holesAskOpen, setHolesAskOpen] = useState(false);
  const [pendingSaveStart, setPendingSaveStart] = useState<{ date: string; hm: string } | null | undefined>(undefined);
  /** Kept across start-hour dialog so holes → fresh is not lost. */
  const [pendingBathLayout, setPendingBathLayout] = useState<"continue" | "fresh" | null>(null);
  /** First paid + confirm: once per code:regime for this modal session. */
  const [paidConfirmAcked, setPaidConfirmAcked] = useState<Set<string>>(() => new Set());
  const [paidConfirmAsk, setPaidConfirmAsk] = useState<{
    code: string;
    name: string;
    paramsLabel: string;
    regimeKey: string;
    max: number;
    /** Set when Add/Save would overflow the package. Confirm pushes this many paid. */
    paidQty?: number;
    inPackage?: number;
    note?: string;
    physioFields?: Record<string, unknown> | null;
    siteIds?: string[];
    siteApplyMode?: "TURN" | "TOGETHER" | null;
    siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
  } | null>(null);
  const [daySeriesCodes, setDaySeriesCodes] = useState<string[]>([]);
  const [loadMatrix, setLoadMatrix] = useState<ProcedureLoadMatrix | null>(null);
  /** After Saxla with misses: replaces heat until dismissed. Quota already returned. */
  const [saveOutcome, setSaveOutcome] = useState<AssignSaveOutcomeState | null>(null);
  const [unseatedLedger, setUnseatedLedger] = useState<AssignToastMiss[]>([]);
  const [stayPlan, setStayPlan] = useState<StayPlan>({ days: [], checkoutYmd: null, closedDays: [], marks: [] });
  /** Working days in stay tail (today…checkout−1). 0 until load — never invent 40. */
  const [staySeatMax, setStaySeatMax] = useState(0);
  const [checkoutMorningStayCap, setCheckoutMorningStayCap] =
    useState<CheckoutMorningStayCapCtx | null>(null);
  const [procedureDurationMinByCode, setProcedureDurationMinByCode] = useState<
    Record<string, number>
  >({});
  const [seatingBudgetMs, setSeatingBudgetMs] = useState(PACKAGE_ASSIGN_SEATING_BUDGET_MS_DEFAULT);
  const [seatingContinued, setSeatingContinued] = useState(false);
  const [saxlaDayStartHour, setSaxlaDayStartHour] = useState(9);
  const [saxlaDayEndHour, setSaxlaDayEndHour] = useState(17);
  const [saxlaClinicDays, setSaxlaClinicDays] = useState<SaxlaClinicDay[]>([]);
  const [courseStarted, setCourseStarted] = useState(false);
  const [planFocus, setPlanFocus] = useState<string | null>(null);
  const [pendingCancel, setPendingCancel] = useState<Set<string>>(new Set());
  const [pendingCut, setPendingCut] = useState<Record<string, number>>({});
  /** Explicit package goal N per lane. Omit → derive from fact±draft/cut. */
  const [laneTarget, setLaneTarget] = useState<Record<string, number>>({});
  const [masseurOptions, setMasseurOptions] = useState<Record<string, Array<{ id: string; fullName: string }>>>({});
  const [masseurByCode, setMasseurByCode] = useState<Record<string, string>>({});
  const [masseurSaved, setMasseurSaved] = useState<Record<string, string>>({});

  const load = useCallback(async (): Promise<PackageAssignedAgg[] | null> => {
    const res = await fetch(
      `/api/sanatorium/episodes/${episodeId}/package-assign?locale=${encodeURIComponent(locale)}`,
    );
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = typeof d?.code === "string" ? d.code : null;
      const serverError = typeof d?.error === "string" ? d.error.trim() : "";
      const gateBlock = normalizeAssignGateBlock(code);
      const scopeOrGate = packageAssignScopeOrGateText(tPhysio, code, serverError);
      const msg =
        code === "NO_PROGRAM_CODE"
          ? tPhysio("packageAssignNoProgramCode")
          : code === "NO_PROGRAM"
            ? tPhysio("packageAssignNoProgram")
            : scopeOrGate
              ? scopeOrGate
              : serverError || tPhysio("packageAssignLoadFailed");
      setBlockReason(
        gateBlock ??
          (code === "NO_PROGRAM" || code === "NO_PROGRAM_CODE" ? code : null),
      );
      setError(msg);
      showApiError({ error: msg });
      return null;
    }
    const payload = d.data ?? d;
    const nextAssigned = (payload.assigned ?? []) as PackageAssignedAgg[];
    setBalances(payload.balances ?? []);
    setAssigned(nextAssigned);
    setStayPlan(
      payload.stayPlan ?? { days: [], checkoutYmd: null, closedDays: [], marks: [] },
    );
    setStaySeatMax(resolveStaySeatMax(payload.staySeatMax));
    setCheckoutMorningStayCap(
      payload.checkoutMorningStayCap && typeof payload.checkoutMorningStayCap === "object"
        ? (payload.checkoutMorningStayCap as CheckoutMorningStayCapCtx)
        : null,
    );
    if (payload.procedureDurationMinByCode && typeof payload.procedureDurationMinByCode === "object") {
      setProcedureDurationMinByCode(
        payload.procedureDurationMinByCode as Record<string, number>,
      );
    } else {
      setProcedureDurationMinByCode({});
    }
    if (typeof payload.seatingBudgetMs === "number" && Number.isFinite(payload.seatingBudgetMs)) {
      setSeatingBudgetMs(payload.seatingBudgetMs);
    }
    if (typeof payload.dayStartHour === "number" && Number.isFinite(payload.dayStartHour)) {
      setSaxlaDayStartHour(payload.dayStartHour);
    }
    if (typeof payload.dayEndHour === "number" && Number.isFinite(payload.dayEndHour)) {
      setSaxlaDayEndHour(payload.dayEndHour);
    }
    if (Array.isArray(payload.saxlaClinicDays)) {
      setSaxlaClinicDays(payload.saxlaClinicDays as SaxlaClinicDay[]);
    }
    setCourseStarted(payload.courseStarted === true);
    if (Array.isArray(payload.daySeriesCodes)) {
      setDaySeriesCodes(payload.daySeriesCodes.map((row: unknown) => String(row)));
    }
    void fetch(
      `/api/sanatorium/procedure-load?locale=${encodeURIComponent(locale)}&bust=${Date.now()}`,
    )
      .then((r) => r.json())
      .then((body) => {
        const data = body?.data ?? body;
        if (data?.rows && data?.days) setLoadMatrix(data as ProcedureLoadMatrix);
      })
      .catch(() => {});
    const optionRows =
      payload.masseurOptions && typeof payload.masseurOptions === "object"
        ? (payload.masseurOptions as Record<string, Array<{ id: string; fullName: string }>>)
        : {};
    setMasseurOptions(optionRows);
    const savedPick: Record<string, string> = {};
    const byCode =
      payload.masseurByCode && typeof payload.masseurByCode === "object"
        ? (payload.masseurByCode as Record<string, string | null>)
        : {};
    for (const code of Object.keys(byCode)) {
      savedPick[code] = typeof byCode[code] === "string" ? byCode[code] : "";
    }
    setMasseurSaved(savedPick);
    setMasseurByCode(savedPick);
    setPoolEligible(payload.poolEligible ?? {});
    setSexBlockedCodes(
      new Set(
        Array.isArray(payload.sexBlockedCodes)
          ? payload.sexBlockedCodes.filter((row: unknown): row is string => typeof row === "string")
          : [],
      ),
    );
    const code = typeof payload.packageCode === "string" ? payload.packageCode : null;
    const ver =
      typeof payload.packageVersion === "number" ? payload.packageVersion : null;
    setPackagePin(code ? (ver != null ? `${code} · v${ver}` : code) : null);
    const known: PackageBlockReason[] = [
      "NO_PROGRAM",
      "NO_PROGRAM_CODE",
      "NO_ANAMNESIS",
      "NO_COMPLAINT",
      "NO_DIAGNOSIS",
      "NO_CARE_TEAM",
      "TEMPLATE_NOT_FOUND",
      "PACKAGE_NIGHTS_BELOW_MIN",
      "INSTANTIATE_FAILED",
    ];
    const block = known.includes(payload.blockReason) ? payload.blockReason : null;
    setBlockReason(block);
    const blockText = packageAssignBlockText(
      tPhysio,
      block,
      typeof payload.packageCode === "string" ? payload.packageCode : "",
      {
        nights:
          typeof payload.blockNights === "number" ? payload.blockNights : null,
        minNights:
          typeof payload.blockMinNights === "number" ? payload.blockMinNights : null,
        message: typeof payload.blockMessage === "string" ? payload.blockMessage : null,
      },
    );
    if (blockText) {
      setError(blockText);
      showApiError({ error: blockText });
    }
    else if (payload.softWarnDay1) setSoftWarn(String(payload.softWarnDay1));
    return nextAssigned;
  }, [episodeId, locale, tPhysio]);

  /** Paid + unpaid extras board — not included in package-assign GET. */
  const loadExtrasBoard = useCallback(async (opts?: { alive?: () => boolean }) => {
    const alive = opts?.alive;
    try {
      const extraRes = await fetch(
        `/api/sanatorium/episodes/${episodeId}/extras-prescribe`,
      );
      if (alive && !alive()) return;
      if (!extraRes.ok) return;
      const data = await extraRes.json();
      if (alive && !alive()) return;
      const payload = data.data ?? data;
      if (payload.prices && typeof payload.prices === "object") {
        setExtraPrices(payload.prices as Record<string, number>);
      }
      const pending = (Array.isArray(payload.items) ? payload.items : []).filter(
        (row: { kind?: string }) => row.kind !== "lab",
      );
      setExtraPending(
        pending.map(
          (row: {
            id: string;
            procedureCode?: string;
            procedureName?: string;
            amountNet?: number;
            kind?: "procedure" | "lab" | "visit";
            regimeKey?: string;
            scheduledAt?: string;
            physioFields?: Record<string, unknown> | null;
            siteIds?: string[];
            siteApplyMode?: "TURN" | "TOGETHER" | null;
            siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
          }) => ({
            id: row.id,
            procedureCode: row.procedureCode || "",
            procedureName: row.procedureName || row.id,
            amountNet: Number(row.amountNet || 0),
            kind: row.kind === "lab" || row.kind === "visit" ? row.kind : "procedure",
            regimeKey: row.regimeKey ?? "",
            scheduledAt: row.scheduledAt,
            physioFields: row.physioFields ?? null,
            siteIds: row.siteIds,
            siteApplyMode: row.siteApplyMode ?? null,
            siteLaterality: row.siteLaterality,
          }),
        ),
      );
      const paid = Array.isArray(payload.paid) ? payload.paid : [];
      setPaidExtras(
        paid.map(
          (row: {
            id: string;
            procedureCode?: string;
            procedureName?: string;
            amountNet?: number;
            regimeKey?: string;
            physioFields?: Record<string, unknown> | null;
            siteIds?: string[];
            siteApplyMode?: "TURN" | "TOGETHER" | null;
            siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
          }) => ({
            id: row.id,
            procedureCode: row.procedureCode || "",
            procedureName: row.procedureName || row.id,
            amountNet: Number(row.amountNet || 0),
            regimeKey: row.regimeKey ?? "",
            physioFields: row.physioFields ?? null,
            siteIds: row.siteIds,
            siteApplyMode: row.siteApplyMode ?? null,
            siteLaterality: row.siteLaterality,
          }),
        ),
      );
    } catch {
      /* optional board */
    }
  }, [episodeId]);

  const refreshBoard = useCallback(async () => {
    await Promise.all([load(), loadExtrasBoard()]);
  }, [load, loadExtrasBoard]);

  const loadRef = useRef(load);
  loadRef.current = load;
  const loadExtrasBoardRef = useRef(loadExtrasBoard);
  loadExtrasBoardRef.current = loadExtrasBoard;
  const localeRef = useRef(locale);
  localeRef.current = locale;
  useEffect(() => {
    if (!open) return;
    // Never hydrate qty from sessionStorage — F5 must show server board only.
    clearPackageAssignDraft(episodeId);
    setDraft([]);
    setExtraDraft([]);
    setPendingCancel(new Set());
    setPendingCut({});
    setExtraPendingCut({});
    setMasseurByCode({});
    setLaneTarget({});
    setStaySeatMax(0);
    setSaveOutcome(null);
    setUnseatedLedger([]);
    setFormLane(null);
    setMasseurSaved({});
    setMasseurOptions({});
    setFormCode(null);
    setFormBurnPool(null);
    setPaidConfirmAcked(new Set());
    setPaidConfirmAsk(null);
    setError(null);
    setSoftWarn(null);
    setBlockReason(null);
    setPackagePin(null);
    setReplaceOpen(false);
    setReplaceFrom("");
    setReplaceTo("");
    setReplaceQty(1);
    setReplaceReason("");
    setReplacePhysio(EMPTY_PHYSIO);
    setReplaceBatchId(null);
    // Drop previous episode's paid/pending until this open's fetch lands.
    setExtraPending([]);
    setPaidExtras([]);
    let cancelled = false;
    void (async () => {
      await Promise.all([
        loadRef.current(),
        loadExtrasBoardRef.current({ alive: () => !cancelled }),
      ]);
    })();
    void (async () => {
      try {
        const [catRes, typesRes] = await Promise.all([
          fetch("/api/physio-catalog"),
          fetch(`/api/procedure-types?locale=${encodeURIComponent(localeRef.current)}`),
        ]);
        if (cancelled) return;
        if (catRes.ok) {
          const data = await catRes.json();
          setCatalog((data.sites ?? data.data?.sites ?? []) as PhysioCatalogSite[]);
          setPrograms((data.programs ?? data.data?.programs ?? []) as PhysioCatalogListItem[]);
          setSubstances(
            (data.substances ?? data.data?.substances ?? []) as PhysioCatalogListItem[],
          );
        }
        if (typesRes.ok) {
          const data = await typesRes.json();
          const rows = (data.data ?? data.items ?? data) as Array<{
            code: string;
            name: string;
            departmentName?: string;
            durationMin?: number | null;
          }>;
          if (Array.isArray(rows)) {
            setAllCodes(
              rows.map((r) => ({
                value: r.code,
                label: r.name || r.code,
                departmentName:
                  "departmentName" in r && typeof r.departmentName === "string"
                    ? r.departmentName
                    : "",
              })),
            );
            setProcedureDurationMinByCode((prev) => {
              const next = { ...prev };
              for (const r of rows) {
                if (!r.code) continue;
                next[r.code] = resolveCheckoutMorningDurationMin(r.durationMin);
              }
              return next;
            });
          }
        }
      } catch {
        /* optional catalogs */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, episodeId]);

  const formName = useMemo(() => {
    if (!formCode) {
      if (formBurnPool) {
        return (
          balances.find((b) => b.procedureCode === formBurnPool)?.procedureName ??
          formBurnPool
        );
      }
      return "";
    }
    const fromPool = formBurnPool
      ? poolEligible[formBurnPool]?.find((s) => s.code === formCode)?.name
      : null;
    if (fromPool) return fromPool;
    return (
      balances.find((b) => b.procedureCode === formCode)?.procedureName ??
      allCodes.find((c) => c.value === formCode)?.label ??
      formCode
    );
  }, [formCode, formBurnPool, balances, poolEligible, allCodes]);

  const procedureNamesByCode = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of balances) {
      if (row.procedureCode && row.procedureName) map[row.procedureCode] = row.procedureName;
    }
    for (const row of allCodes) {
      if (row.value && row.label && !map[row.value]) map[row.value] = row.label;
    }
    return map;
  }, [balances, allCodes]);

  const formFulfillment = useMemo(() => {
    const quota = formBurnPool || formCode;
    if (!quota) return "PROCEDURE_ORDER" as const;
    return (
      balances.find((b) => b.procedureCode === quota)?.fulfillment ?? "PROCEDURE_ORDER"
    );
  }, [formBurnPool, formCode, balances]);
  const formIsStudy = formFulfillment === "LAB_ORDER" || formFulfillment === "VISIT";

  function menuQuotaForAssigned(row: PackageAssignedAgg): string {
    const stamped = row.packageQuotaCode || row.procedureCode;
    if (balances.some((b) => b.procedureCode === stamped)) return stamped;
    const menuCodes = new Set(balances.map((b) => b.procedureCode));
    for (const [pool, skus] of Object.entries(poolEligible)) {
      if (!menuCodes.has(pool)) continue;
      if (skus.some((sku) => sku.code === row.procedureCode)) return pool;
    }
    return stamped;
  }

  function lineIsStudy(line: DraftLine): boolean {
    const quota = line.burnPoolCode || line.procedureCode;
    const fulfillment =
      balances.find((b) => b.procedureCode === quota)?.fulfillment ?? "PROCEDURE_ORDER";
    return fulfillment === "LAB_ORDER" || fulfillment === "VISIT";
  }

  const draftRemaining = useMemo(() => {
    const map = new Map(balances.map((b) => [b.procedureCode, b.remaining]));
    for (const d of draft) {
      const quota = d.burnPoolCode || d.procedureCode;
      map.set(quota, Math.max(0, (map.get(quota) ?? 0) - d.qty));
    }
    for (const row of assigned) {
      if (row.locked) continue;
      const key = assignedKey(row);
      const quota = menuQuotaForAssigned(row);
      const cut = pendingCancel.has(key)
        ? (row.movableOrderIds?.length ?? Math.max(0, row.qty - (row.doneQty ?? 0)))
        : pendingCut[key] ?? 0;
      if (cut > 0) map.set(quota, (map.get(quota) ?? 0) + cut);
    }
    return map;
  }, [balances, poolEligible, draft, assigned, pendingCancel, pendingCut]);

  const hasPendingAdjust =
    pendingCancel.size > 0 || Object.values(pendingCut).some((n) => n > 0);
  const clinicalLock =
    blockReason === "NO_ANAMNESIS" ||
    blockReason === "NO_COMPLAINT" ||
    blockReason === "NO_DIAGNOSIS" ||
    blockReason === "NO_CARE_TEAM";
  const extraDraftTotal = extraDraft.reduce((sum, row) => sum + row.amountNet * row.qty, 0);
  const extraPendingTotal = extraPending.reduce((sum, row) => {
    const stored = row.amountNet > 0 ? row.amountNet : catalogPrice(row.procedureCode);
    return sum + (stored ?? 0);
  }, 0) - Object.entries(extraPendingCut).reduce((sum, [key, qty]) => {
    if (qty < 1) return sum;
    const sample = extraPending.find((row) => extraCutKey(row.procedureCode, regimeOf(row)) === key);
    const unit = sample && sample.amountNet > 0 ? sample.amountNet : catalogPrice(sample?.procedureCode || key);
    return sum + (unit ?? 0) * qty;
  }, 0);
  const masseurDirty = Object.keys({ ...masseurByCode, ...masseurSaved }).some((code) => {
    if (!masseurOptions[code]?.length) return false;
    return (masseurByCode[code] ?? "") !== (masseurSaved[code] ?? "");
  });
  const extraCutCount = Object.values(extraPendingCut).reduce((sum, n) => sum + (n > 0 ? n : 0), 0);
  /** Real Saxla-bound edits only — open form / replace panel do not count. */
  const hasDirtyWork =
    draft.length > 0 ||
    extraDraft.length > 0 ||
    hasPendingAdjust ||
    extraCutCount > 0 ||
    masseurDirty;
  const canSavePackage =
    !blockReason &&
    (draft.length > 0 || hasPendingAdjust || masseurDirty);
  const canSaveExtras =
    !clinicalLock && (extraDraft.length > 0 || extraCutCount > 0);
  const canSave = !busy && (canSavePackage || canSaveExtras);
  const unsaved = hasDirtyWork;

  function clearReplaceState() {
    setReplaceOpen(false);
    setReplaceFrom("");
    setReplaceTo("");
    setReplaceQty(1);
    setReplaceReason("");
    setReplacePhysio(EMPTY_PHYSIO);
    setReplaceBatchId(null);
  }
  function requestClose() {
    if (busy || saveLockRef.current) return;
    if (replaceOpen) clearReplaceState();
    if (paidConfirmAsk) {
      setPaidConfirmAsk(null);
    }
    if (unsaved) {
      setDiscardOpen(true);
      return;
    }
    clearPackageAssignDraft(episodeId);
    setSaveOutcome(null);
    setPaidConfirmAcked(new Set());
    onClose();
  }

  const leftoverDraft = useMemo(() => {
    const used = new Set<string>();
    for (const row of assigned) {
      const key = assignedKey(row);
      if (pendingCancel.has(key)) continue;
      const match = draft.find(
        (d) => !used.has(d.key) && draftMatchesAssigned(d, row, menuQuotaForAssigned(row)),
      );
      if (match) used.add(match.key);
    }
    return draft.filter((d) => !used.has(d.key));
  }, [assigned, draft, pendingCancel, balances, poolEligible]);

  /** Focus assign lane for a miss (DOM id is `code:regimeKey`). */
  function focusMissProcedure(procedureCode: string) {
    if (!procedureCode) return;
    const row = assigned.find((lane) => lane.procedureCode === procedureCode);
    if (row) {
      const key = `${row.procedureCode}:${regimeOf(row)}`;
      setPlanFocus(key);
      document.getElementById(`assign-lane-${key}`)?.scrollIntoView({ block: "nearest" });
      return;
    }
    const draftRow = leftoverDraft.find((lane) => lane.procedureCode === procedureCode);
    if (draftRow) {
      const key = `${draftRow.procedureCode}:${draftRow.fingerprint || ""}`;
      setPlanFocus(key);
      document
        .getElementById(`assign-lane-${key}`)
        ?.scrollIntoView({ block: "nearest" });
      return;
    }
    const el = document.querySelector<HTMLElement>(
      `[id^="assign-lane-${CSS.escape(procedureCode)}:"]`,
    );
    if (el?.id.startsWith("assign-lane-")) {
      setPlanFocus(el.id.slice("assign-lane-".length));
      el.scrollIntoView({ block: "nearest" });
    }
  }

  /** Modal add order → Saxla seats №1 first within a daily-cap block. */
  const saxlaOrderByDraftKey = useMemo(() => {
    const map = new Map<string, number>();
    draft.forEach((line, index) => map.set(line.key, index + 1));
    return map;
  }, [draft]);

  const bathFromOptions = useMemo(
    () =>
      balances
        .filter(
          (b) =>
            b.assignable !== false &&
            !b.isTransfer &&
            b.allowReplace === true,
        )
        .map((b) => ({
          value: b.procedureCode,
          label: `${b.procedureName} (${b.remaining}/${b.quotaTotal})`,
        })),
    [balances],
  );

  const transferBalances = useMemo(
    () =>
      balances.filter(
        (b) => b.isTransfer || isBathTransferQuota(b.procedureCode),
      ),
    [balances],
  );

  const menuBalances = useMemo(
    () =>
      balances.filter(
        (b) =>
          b.assignable !== false &&
          b.fulfillment !== "LAB_ORDER" &&
          b.fulfillment !== "VISIT" &&
          !b.isTransfer &&
          !isBathTransferQuota(b.procedureCode),
      ),
    [balances],
  );

  /** Same block order as left package menu → StayDayGrid row groups. */
  const stayPlanBlockOrder = useMemo(
    () =>
      menuBalances.map((b) => ({
        code: b.procedureCode,
        order: b.procedureOrder ?? 0,
      })),
    [menuBalances],
  );

  const replaceToOptions = useMemo(() => {
    return allCodes.filter((row) => !isReplaceableQuotaLine(row.value, row.label));
  }, [allCodes]);

  const poolSkuOptions = useMemo(() => {
    if (!formBurnPool) return [];
    return (poolEligible[formBurnPool] ?? []).map((s) => ({
      value: s.code,
      label: s.name || s.code,
    }));
  }, [formBurnPool, poolEligible]);

  const formQuotaCode = formBurnPool || formCode;
  const formSlotOpen = assignFormSlotOpen({ formCode, formBurnPool });
  const finishFormTitle = formSlotOpen ? tPhysio("packageAssignFinishFormFirst") : undefined;

  function leaveOpenFormAlone(nextCode: string): boolean {
    const current = { formCode, formBurnPool };
    if (!assignFormSlotOpen(current)) return false;
    return (
      openAssignFormSlot(current, { formCode: nextCode, formBurnPool: null }) === current
    );
  }

  function needsPicker(bal: PackageBalanceRow | undefined): boolean {
    if (!bal) return false;
    // Do not force picker for quota aliases when sex already resolved (needsSkuPicker=false).
    return Boolean(bal.isPool || bal.needsSkuPicker);
  }

  function closeForm() {
    const cleared = cancelAssignFormSlot({
      form: { formCode, formBurnPool, formQty, paramsKey: "" },
      draft,
      extraDraft,
    });
    setFormLane(null);
    setFormCode(cleared.form.formCode);
    setFormBurnPool(cleared.form.formBurnPool);
    setFormQty(cleared.form.formQty);
    setFormPhysio(EMPTY_PHYSIO);
  }

  const extraGroups = useMemo(() => {
    const map = new Map<string, Array<{ value: string; label: string }>>();
    for (const row of allCodes) {
      const key = row.departmentName.trim() || tPhysio("departmentOther");
      const list = map.get(key) ?? [];
      list.push(row);
      map.set(key, list);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0], locale));
  }, [allCodes, locale, tPhysio]);

  /** Inclusive last day of the default seat horizon (day before checkout). */
  function stayHorizonEndYmd(): string | null {
    if (!stayPlan.checkoutYmd) return null;
    return addBakuDays(stayPlan.checkoutYmd, -1);
  }

  /** Distinct civil days in the tail that already hold this procedure. */
  function seatsInHorizonForCode(code: string): number {
    const today = todayBakuYmd();
    const end = stayHorizonEndYmd();
    if (!end || !code) return 0;
    const seen = new Set<string>();
    for (const mark of stayPlan.marks) {
      if (mark.procedureCode !== code) continue;
      if (mark.ymd < today || mark.ymd > end) continue;
      seen.add(mark.ymd);
    }
    return seen.size;
  }

  /** Checkout morning is free for this code (soft bucket for Saxla → ask). */
  function checkoutMorningFreeForCode(code: string): boolean {
    if (!code) return false;
    return isCheckoutMorningSoftEligible({
      checkoutYmd: stayPlan.checkoutYmd,
      todayYmd: todayBakuYmd(),
      closedDays: stayPlan.closedDays,
    });
  }

  function checkoutDayOccupiedForCode(code: string): number {
    if (!stayPlan.checkoutYmd || !code) return 0;
    let n = 0;
    for (const mark of stayPlan.marks) {
      if (mark.procedureCode === code && mark.ymd === stayPlan.checkoutYmd) n += 1;
    }
    return n;
  }

  function checkoutMorningDurationMinForCode(code: string): number {
    const fromBoard = procedureDurationMinByCode[code];
    if (fromBoard != null && Number.isFinite(fromBoard)) return fromBoard;
    return resolveCheckoutMorningDurationMin(undefined);
  }

  /** Max fits-before-departure on checkout civil day (shared rule with server stay cap). */
  function checkoutMorningSlotMaxForCode(code: string): number {
    if (!code || !checkoutMorningFreeForCode(code)) return 0;
    return checkoutMorningGrossSlotMax(
      checkoutMorningStayCap,
      checkoutMorningDurationMinForCode(code),
    );
  }

  /** Soft ask only when departure morning itself can accept a pin. */
  function checkoutMorningAskAllowed(): boolean {
    return isCheckoutMorningSoftEligible({
      checkoutYmd: stayPlan.checkoutYmd,
      todayYmd: todayBakuYmd(),
      closedDays: stayPlan.closedDays,
    });
  }

  /**
   * Unsaved seats for this SKU: package goal above board fact + leftover
   * package draft + unpaid extra draft. Marks on the stay plan are separate
   * (seatsInHorizon). Counting both prevents package×extra double-dip past
   * the free tail (e.g. stepper 12 with only 2 free days left).
   */
  function unsavedStayAddsForCode(code: string): number {
    if (!code) return 0;
    let n = 0;
    for (const row of assigned) {
      if (row.procedureCode !== code) continue;
      n += Math.max(0, currentGoalForAssigned(row) - row.qty);
    }
    for (const line of leftoverDraft) {
      if (line.procedureCode !== code) continue;
      n += Math.max(0, line.qty);
    }
    for (const row of extraDraft) {
      if (row.procedureCode !== code) continue;
      n += Math.max(0, row.qty);
    }
    return n;
  }

  function stayAddOptsForCode(code: string) {
    const slotMax = checkoutMorningSlotMaxForCode(code);
    return {
      seatsInHorizon: seatsInHorizonForCode(code),
      unsavedAdds: unsavedStayAddsForCode(code),
      stayWorkingDays: staySeatMax,
      checkoutMorningFree: checkoutMorningFreeForCode(code),
      checkoutMorningSlotMax: slotMax > 0 ? slotMax : undefined,
      checkoutDayOccupied: slotMax > 0 ? checkoutDayOccupiedForCode(code) : undefined,
    };
  }

  function freeStayAddsForCode(code: string): number {
    return remainingStayAddsWithDraft(stayAddOptsForCode(code));
  }

  /** One refuse path for every + / form / fill-all / extras entry. */
  function refuseNoStayRoom(code: string): boolean {
    if (canAddOneStaySeat(stayAddOptsForCode(code))) return false;
    showApiError({
      error: tPhysio("staySeatMaxExceeded", { max: freeStayAddsForCode(code) }),
    });
    return true;
  }

  /** Hard tail + optional soft checkout morning (anti-sticky still via refuseNoStayRoom). */
  function maxGoalForCode(code: string, assignedQty: number): number {
    const slotMax = checkoutMorningSlotMaxForCode(code);
    return maxEditableStayGoalQty({
      assignedQty,
      seatsInHorizon: seatsInHorizonForCode(code),
      stayWorkingDays: staySeatMax,
      checkoutMorningFree: checkoutMorningFreeForCode(code),
      checkoutMorningSlotMax: slotMax > 0 ? slotMax : undefined,
      checkoutDayOccupied: slotMax > 0 ? checkoutDayOccupiedForCode(code) : undefined,
    });
  }

  function openForm(code: string, fillAllQty = false) {
    if (leaveOpenFormAlone(code)) return;
    const bal = balances.find((b) => b.procedureCode === code);
    const rem = draftRemaining.get(code) ?? bal?.remaining ?? 0;
    const skuForCap =
      bal?.isTransfer || isBathTransferQuota(code)
        ? bathTransferSku(code)
        : bal?.isQuotaAlias
          ? (poolEligible[code] ?? [])[0]?.code ?? code
          : code;
    if (refuseNoStayRoom(skuForCap)) return;
    const qtyCap = Math.max(0, freeStayAddsForCode(skuForCap));
    const fillQty = Math.min(rem, qtyCap);
    const defaultQty = Math.min(1, Math.max(1, fillQty));
    if (bal?.isTransfer || isBathTransferQuota(code)) {
      const sku = bathTransferSku(code);
      if (refuseWrongSex(sku)) return;
      setFormLane("package");
      setFormBurnPool(code);
      setFormCode(sku);
      setFormQty(fillAllQty ? Math.max(1, fillQty) : defaultQty);
      setFormPhysio(gateToPhysio(sku, bal?.procedureName ?? sku));
      return;
    }
    if (refuseWrongSex(code)) return;
    setFormLane("package");
    if (needsPicker(bal)) {
      setFormBurnPool(code);
      // Auto-select when only one eligible SKU (sex-filtered alias or single-member block).
      const eligible = poolEligible[code] ?? [];
      const auto = eligible.length === 1 ? eligible[0].code : null;
      setFormCode(auto);
      setFormQty(fillAllQty ? Math.max(1, fillQty) : defaultQty);
      setFormPhysio(auto ? gateToPhysio(auto, eligible[0]?.name ?? auto) : EMPTY_PHYSIO);
      return;
    }
    // Resolved alias (known sex): burn balance code, assign concrete SKU.
    if (bal?.isQuotaAlias) {
      const eligible = poolEligible[code] ?? [];
      const sku = eligible[0];
      if (sku) {
        setFormBurnPool(code);
        setFormCode(sku.code);
        setFormQty(fillAllQty ? Math.max(1, fillQty) : defaultQty);
        setFormPhysio(gateToPhysio(sku.code, sku.name));
        return;
      }
    }
    const name = bal?.procedureName ?? code;
    setFormBurnPool(null);
    setFormCode(code);
    setFormQty(fillAllQty ? Math.max(1, fillQty) : defaultQty);
    setFormPhysio(gateToPhysio(code, name));
  }

  function selectPoolSku(skuCode: string) {
    if (!formBurnPool || !skuCode) return;
    const name =
      poolEligible[formBurnPool]?.find((s) => s.code === skuCode)?.name ?? skuCode;
    if (refuseNoStayRoom(skuCode)) return;
    const cap = Math.max(0, freeStayAddsForCode(skuCode));
    setFormCode(skuCode);
    setFormQty((prev) => Math.min(Math.max(1, prev), Math.max(1, cap)));
    setFormPhysio(gateToPhysio(skuCode, name));
  }

  function pushDraft(line: Omit<DraftLine, "key">) {
    setDraft((prev) => mergeDraft(prev, line));
  }

  function mergeOrPushPackageLine(line: Omit<DraftLine, "key">): boolean {
    const mergeTarget = findAssignedFormMergeTarget(
      assigned as FormMergeAssignedRow[],
      line,
      (row) => menuQuotaForAssigned(row as PackageAssignedAgg),
    ) as PackageAssignedAgg | undefined;
    if (!mergeTarget) {
      pushDraft(line);
      return false;
    }
    const goal = currentGoalForAssigned(mergeTarget);
    const merged = packageFormMergedGoal(
      goal,
      line.qty,
      maxGoalForCode(mergeTarget.procedureCode, mergeTarget.qty),
    );
    if (!merged.ok) {
      refuseNoStayRoom(mergeTarget.procedureCode);
      return true;
    }
    applyAssignedGoal(mergeTarget, merged.nextGoal);
    return true;
  }

  function openTransferForSku(code: string): string | null {
    const hit = balances.find((row) => {
      const parsed = parseTransferQuota(row.procedureCode);
      return parsed?.sku === code && (draftRemaining.get(row.procedureCode) ?? row.remaining) > 0;
    });
    return hit?.procedureCode ?? null;
  }

  /** Sum remaining across all XFER-* lines targeting this SKU. */
  function transferRemTotalForSku(sku: string): number {
    let sum = 0;
    for (const row of balances) {
      const parsed = parseTransferQuota(row.procedureCode);
      if (parsed?.sku !== sku) continue;
      sum += draftRemaining.get(row.procedureCode) ?? row.remaining;
    }
    return sum;
  }

  function quotaForCode(code: string): { rem: number; burnPool: string | null } {
    const xfer = openTransferForSku(code);
    const xferRem = xfer ? (draftRemaining.get(xfer) ?? 0) : 0;
    if (xfer && xferRem > 0) {
      return { rem: xferRem, burnPool: xfer };
    }
    // Any remaining transfer quota for this SKU (other parents) before Fizio / extras.
    const xferTotal = transferRemTotalForSku(code);
    if (xferTotal > 0) {
      const next = openTransferForSku(code);
      if (next) return { rem: draftRemaining.get(next) ?? 0, burnPool: next };
    }
    const members: Record<string, string[]> = {};
    for (const [pool, skus] of Object.entries(poolEligible)) {
      members[pool] = skus.map((sku) => sku.code);
    }
    return resolveSkuPackageQuota({
      code,
      balances: balances.map((row) => ({
        procedureCode: row.procedureCode,
        remaining: draftRemaining.get(row.procedureCode) ?? 0,
        isPool: row.isPool,
        isQuotaAlias: row.isQuotaAlias,
      })),
      membersByBlock: members,
    });
  }

  function formDetail() {
    const fill = formPhysio.physioFields?.naftalanFill;
    const fillCode =
      fill === "OTURAQ" || fill === "QURSAQ" || fill === "TAM" ? fill : "TAM";
    const siteIds =
      formPhysio.hideSitePicker && formPhysio.siteIds.length === 0
        ? (() => {
            const row = catalog.find((s) => s.code === siteCodeForNaftalanFill(fillCode));
            return row ? [row.id] : [];
          })()
        : formPhysio.siteIds;
    return {
      note: formPhysio.note ?? "",
      physioFields: (() => {
        const base = { ...(formPhysio.physioFields ?? {}) } as Record<string, unknown>;
        if (formQty <= 1) delete base.bathSequence;
        return base;
      })(),
      siteIds,
      siteApplyMode: (formPhysio.hideSitePicker
        ? "TOGETHER"
        : formPhysio.siteApplyMode) as "TURN" | "TOGETHER" | null,
      siteLaterality: formPhysio.siteLaterality,
      paramsLabel: paramsLabelFromPhysio({ ...formPhysio, siteIds }, catalog, locale, { programs, substances }),
    };
  }

  function formDraftLine(): Omit<DraftLine, "key"> | null {
    if (!formCode || !formQuotaCode) return null;
    const quota = formBurnPool
      ? { rem: draftRemaining.get(formBurnPool) ?? 0, burnPool: formBurnPool }
      : quotaForCode(formCode);
    const cap = formFulfillment === "LAB_ORDER" ? 1 : formQty;
    const qty = Math.min(formQty, quota.rem, cap);
    if (qty < 1) return null;
    const detail = formDetail();
    return {
      procedureCode: formCode,
      procedureName: formName,
      qty,
      ...detail,
      fingerprint: fingerprintFromPhysio(formPhysio),
      burnPoolCode: quota.burnPool,
    };
  }

  /** Package portion of the open form. Paid overflow is never attached silently. */
  function readOpenFormContribution(): {
    packageLine: DraftLine | null;
    paidExtra: ExtraDraftLine | null;
    paidOverflow: number;
  } {
    if (!formCode) return { packageLine: null, paidExtra: null, paidOverflow: 0 };
    if (formLane === "extra") {
      const unit = catalogPrice(formCode) ?? 0;
      return {
        packageLine: null,
        paidOverflow: 0,
        paidExtra: {
          key: `${formCode}-flush`,
          procedureCode: formCode,
          procedureName: formName,
          qty: Math.max(1, formQty),
          amountNet: unit,
          note: formPhysio.note ?? "",
          physioFields: formPhysio.physioFields ?? null,
          siteIds: formPhysio.siteIds,
          siteApplyMode: formPhysio.siteApplyMode,
          siteLaterality: formPhysio.siteLaterality,
          paramsLabel: paramsLabelFromPhysio(formPhysio, catalog, locale, { programs, substances }),
        },
      };
    }
    const flushed = formDraftLine();
    const quota = formBurnPool
      ? { rem: draftRemaining.get(formBurnPool) ?? 0 }
      : quotaForCode(formCode);
    const plan = planPackageAdd({
      requestedQty: formQty,
      packageRemaining: quota.rem,
      stayFree: formQty,
      labCap: formFulfillment === "LAB_ORDER" ? 1 : null,
    });
    return {
      packageLine:
        plan.inPackageQty >= 1 && flushed
          ? { ...flushed, key: `${formCode}-flush`, qty: plan.inPackageQty }
          : null,
      paidExtra: null,
      paidOverflow: plan.paidOverflow,
    };
  }

  function addExtraFromForm() {
    if (!formCode) return;
    if (refuseNoStayRoom(formCode)) return;
    const free = freeStayAddsForCode(formCode);
    const unit = catalogPrice(formCode) ?? 0;
    const fill = formPhysio.physioFields?.naftalanFill;
    const fillCode =
      fill === "OTURAQ" || fill === "QURSAQ" || fill === "TAM" ? fill : "TAM";
    const occupancy =
      formPhysio.hideSitePicker && formPhysio.siteIds.length === 0
        ? (() => {
            const row = catalog.find((s) => s.code === siteCodeForNaftalanFill(fillCode));
            return row ? [row.id] : [];
          })()
        : formPhysio.siteIds;
    const qty = Math.min(Math.max(1, formQty), free);
    if (qty < 1) return;
    setExtraDraft((prev) => [
      ...prev,
      {
        key: `${formCode}-${Date.now()}`,
        procedureCode: formCode,
        procedureName: formName,
        qty,
        amountNet: unit,
        note: formPhysio.note ?? "",
        physioFields: (() => {
          const base = { ...(formPhysio.physioFields ?? {}) } as Record<string, unknown>;
          if (qty <= 1) delete base.bathSequence;
          return base;
        })(),
        siteIds: occupancy,
        siteApplyMode: formPhysio.hideSitePicker ? "TOGETHER" : formPhysio.siteApplyMode,
        siteLaterality: formPhysio.siteLaterality,
        paramsLabel: paramsLabelFromPhysio({ ...formPhysio, siteIds: occupancy }, catalog, locale, { programs, substances }),
      },
    ]);
    closeForm();
  }

  function pushPaid(
    code: string,
    name: string,
    qty: number,
    extra?: Partial<Omit<ExtraDraftLine, "key" | "procedureCode" | "procedureName" | "qty" | "amountNet">>,
  ) {
    if (qty < 1) return;
    const unit = catalogPrice(code) ?? 0;
    const paramsLabel = extra?.paramsLabel ?? "";
    const regimeKey = regimeOf(extra ?? {});
    setExtraDraft((prev) => {
      const hit = prev.find((row) => row.procedureCode === code && regimeOf(row) === regimeKey);
      if (hit) {
        return prev.map((row) => (row.key === hit.key ? { ...row, qty: row.qty + qty } : row));
      }
      return [
        ...prev,
        {
          key: `${code}-paid-${regimeKey || "plain"}`,
          procedureCode: code,
          procedureName: name,
          qty,
          amountNet: unit,
          note: extra?.note ?? "",
          physioFields: extra?.physioFields ?? null,
          siteIds: extra?.siteIds ?? [],
          siteApplyMode: extra?.siteApplyMode ?? null,
          siteLaterality: extra?.siteLaterality,
          paramsLabel,
        },
      ];
    });
  }

  function refuseWrongSex(code: string): boolean {
    if (!sexBlockedCodes.has(code)) return false;
    showApiError({ error: tPhysio("packageAssignMissCabinSex") });
    return true;
  }

  function openCatalogLine(code: string, name: string) {
    if (leaveOpenFormAlone(code)) return;
    if (refuseWrongSex(code)) return;
    const xfer = openTransferForSku(code);
    if (xfer && (draftRemaining.get(xfer) ?? 0) > 0) {
      openForm(xfer);
      return;
    }
    if (refuseNoStayRoom(code)) return;
    setFormLane("package");
    setFormBurnPool(null);
    setFormCode(code);
    setFormQty(1);
    setFormPhysio(gateToPhysio(code, name));
  }

  function addDraft() {
    if (formCode && refuseWrongSex(formCode)) return;
    if (formLane === "extra") {
      addExtraFromForm();
      return;
    }
    if (!formCode) return;
    if (refuseNoStayRoom(formCode)) return;
    const free = freeStayAddsForCode(formCode);
    const quota = formBurnPool
      ? { rem: draftRemaining.get(formBurnPool) ?? 0, burnPool: formBurnPool }
      : quotaForCode(formCode);
    const plan = planPackageAdd({
      requestedQty: formQty,
      packageRemaining: quota.rem,
      stayFree: free,
      labCap: formFulfillment === "LAB_ORDER" ? 1 : null,
    });
    const detail = formDetail();
    if (plan.inPackageQty >= 1) {
      mergeOrPushPackageLine({
        procedureCode: formCode,
        procedureName: formName,
        qty: plan.inPackageQty,
        ...detail,
        fingerprint: fingerprintFromPhysio(formPhysio),
        burnPoolCode: quota.burnPool,
      });
    }
    if (plan.paidOverflow > 0) {
      setPaidConfirmAsk({
        code: formCode,
        name: formName,
        paramsLabel: detail.paramsLabel,
        regimeKey: regimeOf(detail),
        max: Math.max(0, free),
        paidQty: plan.paidOverflow,
        inPackage: plan.inPackageQty,
        note: detail.note,
        physioFields: detail.physioFields,
        siteIds: detail.siteIds,
        siteApplyMode: detail.siteApplyMode,
        siteLaterality: detail.siteLaterality,
      });
      if (plan.inPackageQty >= 1) closeForm();
      return;
    }
    if (plan.inPackageQty >= 1) closeForm();
  }

  function fillAll(code: string) {
    if (leaveOpenFormAlone(code)) return;
    const bal = balances.find((b) => b.procedureCode === code);
    const rem = draftRemaining.get(code) ?? bal?.remaining ?? 0;
    if (rem < 1) return;
    const skuForCap =
      bal?.isTransfer || isBathTransferQuota(code)
        ? bathTransferSku(code)
        : bal?.isQuotaAlias
          ? (poolEligible[code] ?? [])[0]?.code ?? code
          : code;
    if (refuseNoStayRoom(skuForCap)) return;
    const free = freeStayAddsForCode(skuForCap);
    const qty = Math.min(rem, free);
    // Transfer remainder: burn XFER key, assign real SKU — never send XFER as procedureCode.
    if (bal?.isTransfer || isBathTransferQuota(code)) {
      const sku = bathTransferSku(code);
      if (refuseWrongSex(sku)) return;
      openForm(code, true);
      return;
    }
    if (refuseWrongSex(code)) return;
    if (needsPicker(bal)) {
      openForm(code, true);
      return;
    }
    // Resolved quota alias (known sex): burn pool code + concrete SKU.
    if (bal?.isQuotaAlias) {
      const eligible = poolEligible[code] ?? [];
      const sku = eligible[0];
      if (!sku) {
        openForm(code, true);
        return;
      }
      if (refuseWrongSex(sku.code)) return;
      const physio = gateToPhysio(sku.code, sku.name);
      mergeOrPushPackageLine({
        procedureCode: sku.code,
        procedureName: sku.name,
        qty,
        note: "",
        physioFields: {},
        siteIds: [],
        siteApplyMode: null,
        paramsLabel: "",
        fingerprint: fingerprintFromPhysio(physio),
        burnPoolCode: code,
      });
      return;
    }
    const name = bal?.procedureName ?? code;
    const physio = gateToPhysio(code, name);
    mergeOrPushPackageLine({
      procedureCode: code,
      procedureName: name,
      qty,
      note: "",
      physioFields: {},
      siteIds: [],
      siteApplyMode: null,
      paramsLabel: "",
      fingerprint: fingerprintFromPhysio(physio),
    });
  }

  function bathFields(
    _code: string,
    fields: Record<string, unknown> | null | undefined,
  ): Record<string, unknown> | null {
    return fields ?? null;
  }

  function defaultStartPoint(): { date: string; hm: string } {
    const { ymd, hour, minute } = defaultSaxlaDialogStart({
      now: new Date(),
      dayStartHour: saxlaDayStartHour,
      dayEndHour: saxlaDayEndHour,
      days: saxlaClinicDays.length > 0 ? saxlaClinicDays : undefined,
    });
    return { date: ymd, hm: formatSaxlaHm({ hour, minute }) };
  }

  function noonMissNames(
    rows: Array<{
      reason?: string;
      procedureName?: string;
      procedureCode?: string;
      hitAttemptCap?: boolean;
      schedulingMode?: string;
    }>,
  ): string[] {
    return rows
      .filter((row) => isPackageAssignNoonHold(row))
      .map((row) => row.procedureName || row.procedureCode)
      .filter((name): name is string => Boolean(name))
      .filter((name, index, all) => all.indexOf(name) === index);
  }

  function placeMissText(
    misses:
      | Array<{
          ymd?: string;
          reason?: string;
          procedureName?: string;
          procedureCode?: string;
          hitAttemptCap?: boolean;
        }>
      | undefined,
  ): string {
    return formatPackageAssignMissLines(misses, tPhysio);
  }

  /** Misses → outcome panel (swap heat); full toast only when everything placed. */
  function publishAssignOutcome(requested: AssignToastLine[], misses: AssignToastMiss[]) {
    if (misses.length > 0) {
      setSaveOutcome({ requested, misses });
      const placedLines = buildPackageAssignPlacedLines(requested, misses, (key, values) =>
        tPhysio(key, values),
      );
      if (placedLines.length > 0) {
        showSuccess(placedLines.slice(0, 8).join("\n"));
      }
      return;
    }
    setSaveOutcome(null);
    toastPackageAssignOutcome(requested, misses, (key, values) => tPhysio(key, values));
  }

  function replaceReasonToast(): string {
    const name =
      balances.find((row) => row.procedureCode === replaceFrom)?.procedureName ??
      replaceFrom;
    return tPhysio("replaceBathsNeedReason", { name: name || "—" });
  }

  function assignSaveMessage(payload: {
    code?: unknown;
    error?: unknown;
    misses?: Array<{ ymd?: string; reason?: string; hitAttemptCap?: boolean }>;
  }): string {
    const code = typeof payload.code === "string" ? payload.code : null;
    const serverError = typeof payload.error === "string" ? payload.error.trim() : "";
    const misses = placeMissText(payload.misses);
    if (misses) return misses;
    if (code === "CABIN_SEX") return tPhysio("packageAssignMissCabinSex");
    if (code === "STAY_QTY_EXCEEDED") {
      const match =
        typeof payload.error === "string"
          ? /remaining stay days \((\d+)\)/i.exec(payload.error)
          : null;
      return tPhysio("staySeatMaxExceeded", {
        max: match?.[1] ?? String(Math.max(0, staySeatMax)),
      });
    }
    if (code === "MASSEUR_NOT_SKILLED") return tPhysio("masseurNotSkilled");
    if (code === "NO_CABIN") return tPhysio("packageAssignNoCabin", { names: serverError });
    if (code === "PLACE_FAILED") {
      if (
        !serverError ||
        serverError === "Package seating failed" ||
        serverError.includes("prisma.") ||
        serverError.includes("No record was found")
      ) {
        return tPhysio("packageAssignPlaceFailed");
      }
      return serverError;
    }
    if (code === "NOT_IN_PROCEDURES") return tPhysio("packageAssignNotInProcedures");
    if (code === "NO_SERVICE") return tPhysio("packageAssignNoService");
    {
      const scopeOrGate = packageAssignScopeOrGateText(tPhysio, code, serverError);
      if (scopeOrGate) return scopeOrGate;
    }
    if (code === "LAB_ALREADY_OPEN") return tPhysio("packageAssignLabOpen");
    if (code === "LAB_UNPAID_EXISTS") return tPhysio("labUnpaidCheque");
    if (code === "LAB_BROUGHT_IN_COVERS" || code === "BROUGHT_IN_ACCEPTED") {
      return tPhysio("labBroughtInCovers");
    }
    if (code === "LAB_ONE") return tPhysio("packageAssignLabOne");
    if (code === "REASON_REQUIRED") return replaceReasonToast();
    {
      const mapped = mapPackageAssignError(code, serverError, (key, values) =>
        tPhysio(key as "packageAssignErrQuotaExceeded", values),
      );
      if (mapped) return mapped;
    }
    if (serverError) return code && code !== "PLACE_FAILED" && !serverError.includes(code)
      ? `${serverError} (${code})`
      : serverError;
    return tc("saveFailed");
  }

  function masseurPrefs(): Array<{ procedureCode: string; practitionerId: string | null }> {
    const codes = new Set([...Object.keys(masseurByCode), ...Object.keys(masseurSaved)]);
    const prefs: Array<{ procedureCode: string; practitionerId: string | null }> = [];
    for (const code of codes) {
      if (!masseurOptions[code]?.length) continue;
      const next = masseurByCode[code] ?? "";
      const prev = masseurSaved[code] ?? "";
      if (next === prev) continue;
      prefs.push({ procedureCode: code, practitionerId: next || null });
    }
    return prefs;
  }

  function masseurIdFor(code: string): string | null {
    if (!masseurOptions[code]?.length) return null;
    return masseurByCode[code] || null;
  }

  function hardSeriesHasHoles(procedureCode: string): boolean {
    if (!daySeriesCodes.includes(procedureCode)) return false;
    const own = stayPlan.marks
      .filter((m) => m.procedureCode === procedureCode && !m.paid)
      .map((m) => m.ymd)
      .sort();
    if (own.length === 0) return false;
    const last = own[own.length - 1]!;
    const closed = new Set(stayPlan.closedDays);
    for (const d of stayPlan.days) {
      if (d >= last) break;
      if (closed.has(d)) continue;
      if (!own.includes(d)) return true;
    }
    return false;
  }

  function daySeriesNeedsHolesAsk(): boolean {
    return draft
      .filter((d) => d.qty > 0)
      .some((d) => daySeriesCodes.includes(d.procedureCode) && hardSeriesHasHoles(d.procedureCode));
  }

  /** Saxla entry: may still need start-hour then holes ask (ADR order). */
  async function save(start?: { date: string; hm: string }, bathLayout: "continue" | "fresh" = "continue") {
    await runPackageSave(start, bathLayout, false);
  }

  /** After holes continue/fresh — do not re-ask holes. */
  async function saveWithLayout(
    start: { date: string; hm: string } | undefined,
    bathLayout: "continue" | "fresh",
  ) {
    await runPackageSave(start, bathLayout, true);
  }

  async function runPackageSave(
    start: { date: string; hm: string } | undefined,
    bathLayout: "continue" | "fresh",
    holesResolved: boolean,
  ) {
    if (saveLockRef.current || busy) return;
    let extras = extraDraft;
    let lines = draft;
    let packageUnplaced: Array<{
      procedureCode: string;
      procedureName?: string;
      qty: number;
      reason?: string;
      burnPoolCode?: string | null;
      days?: AssignDayVerdict[];
    }> = [];
    const openForm = readOpenFormContribution();
    if (openForm.paidOverflow > 0 && formCode && formLane !== "extra") {
      const detail = formDetail();
      setPaidConfirmAsk({
        code: formCode,
        name: formName,
        paramsLabel: detail.paramsLabel,
        regimeKey: regimeOf(detail),
        max: Math.max(0, freeStayAddsForCode(formCode)),
        paidQty: openForm.paidOverflow,
        inPackage: openForm.packageLine?.qty ?? 0,
        note: detail.note,
        physioFields: detail.physioFields,
        siteIds: detail.siteIds,
        siteApplyMode: detail.siteApplyMode,
        siteLaterality: detail.siteLaterality,
      });
      return;
    }
    if (openForm.packageLine) {
      lines = linesForPackageSave(lines, openForm.packageLine, regimeOf);
    }
    if (openForm.paidExtra) extras = [...extras, openForm.paidExtra];
    const cancelKeys = pendingCancel;
    const cuts = pendingCut;
    const hasAdjust =
      cancelKeys.size > 0 || Object.values(cuts).some((n) => n > 0);
    const prefs = masseurPrefs();
    const extraRemovals = Object.entries(extraPendingCut)
      .filter(([, qty]) => qty > 0)
      .map(([key, qty]) => {
        const matches = extraPending
          .filter((row) => extraCutKey(row.procedureCode, regimeOf(row)) === key)
          .sort((a, b) => (b.scheduledAt ?? "").localeCompare(a.scheduledAt ?? ""));
        const sample = matches[0];
        return {
          procedureCode: sample?.procedureCode || key.split("|")[0] || key,
          qty,
          kind: sample?.kind ?? "procedure",
          orderIds: matches.slice(0, qty).map((row) => row.id),
        };
      });
    if (lines.length === 0 && !hasAdjust && extras.length === 0 && extraRemovals.length === 0 && prefs.length === 0) {
      if (replaceFrom !== "" || replaceTo !== "" || replaceReason.trim() !== "") {
        await submitReplace();
        return;
      }
      onClose();
      return;
    }
    const needsSlot = lines.some((line) => !lineIsStudy(line));
    // ADR: start-course → holes ask → Saxla → checkout-morning.
    if (lines.length > 0 && needsSlot && !blockReason && !start && !courseStarted && assigned.length === 0) {
      const point = defaultStartPoint();
      setStartDate(point.date);
      setStartHm(point.hm);
      setPendingBathLayout(bathLayout);
      setHolesAskOpen(false);
      setStartOpen(true);
      return;
    }
    if (!holesResolved && bathLayout === "continue" && daySeriesNeedsHolesAsk()) {
      setPendingSaveStart(start === undefined ? undefined : start);
      setPendingBathLayout(null);
      setStartOpen(false);
      setHolesAskOpen(true);
      return;
    }
    saveLockRef.current = true;
    setBusy(true);
    setSeatingContinued(false);
    setError(null);
    let pendingCheckout: { names: string[]; package: boolean; extras: boolean } | null = null;
    /** Noon-hold leftovers when soft checkout is impossible (Sunday/closed) — drop like refuse. */
    let releasePackageHold = false;
    let releaseExtrasHold = false;
    const outcomeRequested: AssignToastLine[] = [];
    const outcomeMisses: AssignToastMiss[] = [];
    try {
      const adjust: Array<{ procedureCode: string; cancelOrderIds: string[] }> = [];
      for (const row of assigned) {
        if (row.locked) continue;
        const key = assignedKey(row);
        const cut = cuts[key] ?? 0;
        const cancelAll = cancelKeys.has(key) || cut >= row.qty;
        if (!cancelAll && cut < 1) continue;
        const movable = row.movableOrderIds ?? [];
        const drop = cancelAll || cut >= movable.length ? movable : movable.slice(0, cut);
        if (drop.length === 0) continue;
        adjust.push({ procedureCode: row.procedureCode, cancelOrderIds: drop });
      }
      const sendLines = lines.length > 0 && !blockReason;
      const sendPrefs = prefs.length > 0 && !blockReason;
      const sendExtras = (extras.length > 0 || extraRemovals.length > 0) && !clinicalLock;
      const res = await fetch(`/api/sanatorium/episodes/${episodeId}/package-assign/commit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lines: sendLines
            ? lines.map((d) => ({
                procedureCode: d.procedureCode,
                qty: d.qty,
                note: d.note || null,
                physioFields: bathFields(d.procedureCode, d.physioFields),
                siteIds: d.siteIds ?? [],
                siteApplyMode: d.siteApplyMode ?? null,
                siteLaterality: d.siteLaterality ?? {},
                burnPoolCode: d.burnPoolCode ?? null,
                preferredPractitionerId: masseurIdFor(d.procedureCode),
              }))
            : [],
          ...(sendPrefs ? { staffPrefs: prefs } : {}),
          ...(adjust.length > 0 ? { adjust } : {}),
          ...(sendExtras
            ? {
                extras: {
                  lines: extras.map((row) => ({
                    procedureCode: row.procedureCode,
                    qty: row.qty,
                    note: row.note || null,
                    physioFields: row.physioFields ?? null,
                    siteIds: row.siteIds ?? [],
                    siteApplyMode: row.siteApplyMode ?? null,
                    siteLaterality: row.siteLaterality ?? {},
                    preferredPractitionerId: masseurIdFor(row.procedureCode),
                  })),
                  ...(extraRemovals.length > 0 ? { removals: extraRemovals } : {}),
                },
              }
            : {}),
          ...(start
            ? (() => {
                const hm = parseSaxlaHm(start.hm) ?? { hour: 9, minute: 0 };
                return {
                  startOn: start.date,
                  startHour: hm.hour,
                  startMinute: hm.minute,
                  startHm: formatSaxlaHm(hm),
                };
              })()
            : {}),
          ...(bathLayout === "fresh" ? { bathLayout: "fresh" } : {}),
          ...(contraReasonRef.current.trim().length >= MIN_CONTRAINDICATION_OVERRIDE_REASON
            ? { contraindicationOverride: { reason: contraReasonRef.current.trim() } }
            : {}),
        }),
      });
      const commitBody = await res.json().catch(() => ({}));
      const payload = commitBody.data ?? commitBody;
      packageUnplaced = (Array.isArray(payload.unplaced) ? payload.unplaced : [])
        .filter(
          (row: { procedureCode?: unknown; qty?: unknown }) =>
            typeof row?.procedureCode === "string" && typeof row?.qty === "number" && row.qty > 0,
        )
        .map(
          (row: {
            procedureCode: string;
            procedureName?: string;
            qty: number;
            reason?: string;
            burnPoolCode?: string | null;
            days?: unknown;
          }) => ({
            procedureCode: row.procedureCode,
            procedureName: row.procedureName,
            qty: row.qty,
            reason: row.reason,
            burnPoolCode: row.burnPoolCode ?? null,
            days: readAssignDayVerdicts(row.days),
          }),
        );
      const after = packageAssignDraftAfterCommit({
        ok: res.ok,
        lines,
        unplaced: packageUnplaced,
      });
      if (!res.ok) {
        const code = typeof commitBody?.code === "string" ? commitBody.code : null;
        if (!after.clearCuts) {
          // Nothing was written. Keep pendingCut / pendingCancel for a single retry.
        }
        await refreshBoard();
        onSaved();
        if (code === "QUOTA_REMAINING") {
          const failures = readQuotaRemainingLines(commitBody);
          const recovered = recoverQuotaRemainingDraft({
            extraDraft: extras,
            failures: failures.map((row) => ({
              procedureCode: row.procedureCode,
              remaining: row.remaining,
            })),
          });
          setExtraDraft(recovered.extras);
          if (recovered.packageMoves.length > 0) {
            setDraft((prev) => {
              let next = prev;
              for (const move of recovered.packageMoves) {
                const source = extras.find((row) => row.procedureCode === move.procedureCode);
                const detailLine = failures.find((row) => row.procedureCode === move.procedureCode);
                if (!source) continue;
                const burn =
                  detailLine && detailLine.quotaCode !== source.procedureCode
                    ? detailLine.quotaCode
                    : null;
                next = mergeDraft(next, {
                  procedureCode: source.procedureCode,
                  procedureName: detailLine?.procedureName || source.procedureName,
                  qty: move.qty,
                  note: source.note ?? "",
                  physioFields: source.physioFields ?? null,
                  siteIds: source.siteIds ?? [],
                  siteApplyMode: source.siteApplyMode ?? null,
                  siteLaterality: source.siteLaterality,
                  paramsLabel: source.paramsLabel,
                  fingerprint: JSON.stringify({
                    note: source.note ?? "",
                    siteApplyMode: source.siteApplyMode ?? "",
                    physioFields: source.physioFields ?? {},
                    siteIds: [...(source.siteIds ?? [])].sort(),
                    siteLaterality: source.siteLaterality ?? {},
                  }),
                  burnPoolCode: burn,
                });
              }
              return next;
            });
          }
        }
        if (code === "CONTRAINDICATED" && canOverrideContra) {
          const raw = commitBody?.contraindications;
          const hits = Array.isArray(raw)
            ? raw.flatMap((row: { procedureCode?: unknown; procedureName?: unknown; bodyParts?: unknown }) => {
                if (!row || typeof row.procedureCode !== "string") return [];
                const bodyParts = Array.isArray(row.bodyParts)
                  ? row.bodyParts.filter((part): part is string => typeof part === "string")
                  : [];
                return [{
                  procedureCode: row.procedureCode,
                  procedureName: typeof row.procedureName === "string" ? row.procedureName : row.procedureCode,
                  bodyParts,
                }];
              })
            : [];
          setContraAsk({ hits, reason: "" });
          setError(assignSaveMessage(commitBody));
          return;
        }
        showApiError(
          {
            error:
              code === "QUOTA_REMAINING"
                ? formatQuotaRemainingError(commitBody, (key, values) => tPhysio(key, values))
                : code === "STAY_QTY_EXCEEDED"
                  ? tPhysio("staySeatMaxExceeded", {
                      max: String(
                        (() => {
                          const m =
                            typeof commitBody?.error === "string"
                              ? /remaining stay days \((\d+)\)/i.exec(commitBody.error)
                              : null;
                          return m?.[1] ?? Math.max(0, staySeatMax);
                        })(),
                      ),
                    })
                  : code === "NO_PRICE"
                    ? tPhysio("labExtraNoPrice")
                  : code === "CABIN_SEX"
                    ? tPhysio("packageAssignMissCabinSex")
                  : code === "MASSEUR_NOT_SKILLED"
                    ? tPhysio("masseurNotSkilled")
                  : assignSaveMessage(commitBody),
          },
          tc("saveFailed"),
        );
        return;
      }
      contraReasonRef.current = "";
      setContraAsk(null);
      const missRows: AssignToastMiss[] = Array.isArray(payload.misses) ? payload.misses : [];
      if (sendLines) {
        outcomeRequested.push(
          ...lines.map((row) => ({
            procedureCode: row.procedureCode,
            procedureName: row.procedureName,
            qty: row.qty,
          })),
        );
      }
      if (sendExtras && extras.length > 0) {
        outcomeRequested.push(
          ...extras.map((row) => ({
            procedureCode: row.procedureCode,
            procedureName: row.procedureName,
            qty: row.qty,
          })),
        );
      }
      if (packageUnplaced.length > 0) {
        outcomeMisses.push(
          ...packageUnplaced.map((row) => ({
            procedureCode: row.procedureCode,
            procedureName: row.procedureName,
            reason: row.reason,
            qty: row.qty,
            days: row.days,
          })),
        );
      }
      if (missRows.length > 0) {
        outcomeMisses.push(...missRows);
      }
      const noonNames = noonMissNames(missRows);
      if (noonNames.length > 0) {
        if (checkoutMorningAskAllowed()) {
          pendingCheckout = { names: noonNames, package: sendLines, extras: sendExtras };
        } else if (sendLines) {
          releasePackageHold = true;
        } else if (sendExtras) {
          releaseExtrasHold = true;
        }
      }
      const touchedProcedures = new Set<string>();
      if (sendLines) {
        for (const row of lines) {
          if (row.qty > 0 && row.procedureCode) touchedProcedures.add(row.procedureCode);
        }
      }
      if (sendExtras) {
        for (const row of extras) {
          if (row.qty > 0 && row.procedureCode) touchedProcedures.add(row.procedureCode);
        }
        for (const row of extraRemovals) {
          if (row.procedureCode) touchedProcedures.add(row.procedureCode);
        }
      }
      for (const row of adjust) {
        if (row.procedureCode) touchedProcedures.add(row.procedureCode);
      }
      for (const miss of outcomeMisses) {
        const key = miss.procedureCode || miss.procedureName;
        if (key) touchedProcedures.add(key);
      }
      setUnseatedLedger((prev) =>
        mergeUnseatedLedgerMisses(prev, outcomeMisses, touchedProcedures),
      );
      if (payload.softWarn) setSoftWarn(String(payload.softWarn));
      setSeatingContinued(payload.seatingContinued === true);
      if (sendLines || sendExtras) setCourseStarted(true);
      if (outcomeRequested.length > 0) {
        const missesForPanel = pendingCheckout
          ? outcomeMisses.filter((row) => !isPackageAssignNoonHold(row))
          : outcomeMisses;
        publishAssignOutcome(outcomeRequested, missesForPanel);
      }
      const placedLater = readPlacedLaterWarnings(payload.placedLaterWarnings);
      if (placedLater.length > 0) {
        showWarning(
          formatPlacedLaterWarningLines(placedLater, (key, values) => tPhysio(key, values)).join(
            "\n",
          ),
        );
      }
      if (!pendingCheckout && releasePackageHold) {
        await fetch(`/api/sanatorium/episodes/${episodeId}/package-assign`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ releaseUnseated: true, lines: [] }),
        });
      }
      if (!pendingCheckout && releaseExtrasHold) {
        await fetch(`/api/sanatorium/episodes/${episodeId}/extras-prescribe`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ releaseHeld: true, lines: [] }),
        });
      }
      setStartOpen(false);
      setDraft(after.draft);

      setExtraDraft([]);
      setExtraPendingCut({});
      setPendingCancel(new Set());
      setPendingCut({});
      setLaneTarget({});
      clearPackageAssignDraft(episodeId);
      closeForm();
      await refreshBoard();
      onSaved();
      if (pendingCheckout) {
        setCheckoutAsk(pendingCheckout);
      }
    } catch {
      // Keep in-memory draft for retry; do not write sessionStorage qty zombies.
      showApiError({ error: tc("saveFailed") });
    } finally {
      saveLockRef.current = false;
      setBusy(false);
    }
  }

  function keptOfAssigned(row: PackageAssignedAgg): number {
    const movable =
      row.movableOrderIds?.length ?? (row.locked ? 0 : Math.max(0, row.qty - (row.doneQty ?? 0)));
    return Math.max(row.doneQty ?? 0, row.qty - movable);
  }

  function currentGoalForAssigned(row: PackageAssignedAgg): number {
    const key = assignedKey(row);
    if (laneTarget[key] != null) return laneTarget[key]!;
    const cut = pendingCancel.has(key)
      ? Math.max(0, row.qty - keptOfAssigned(row))
      : pendingCut[key] ?? 0;
    const draftQty =
      draft.find((d) => draftMatchesAssigned(d, row, menuQuotaForAssigned(row)))?.qty ?? 0;
    return row.qty - cut + draftQty;
  }

  function applyAssignedGoal(row: PackageAssignedAgg, target: number) {
    const key = assignedKey(row);
    if (pendingCancel.has(key)) {
      setPendingCancel((prev) => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
    const fact = row.qty;
    const kept = keptOfAssigned(row);
    let quota = menuQuotaForAssigned(row);
    const existing = draft.find((d) => draftMatchesAssigned(d, row, quota));
    const currentDraft = existing?.qty ?? 0;
    let rem = (draftRemaining.get(quota) ?? 0) + currentDraft;
    // Chain other parent→SKU transfers before falling through to extras.
    if (target > fact && rem < 1) {
      const nextXfer = openTransferForSku(row.procedureCode);
      if (nextXfer) {
        quota = nextXfer;
        rem = (draftRemaining.get(nextXfer) ?? 0) + currentDraft;
      }
    }
    // Cap package goal at fact+rem; overflow is handled by unified stepper → extras.
    const capped =
      target > fact ? Math.min(target, fact + Math.max(0, rem)) : target;
    const { goal, draft: need, cut } = packageAssignGoalLayers({
      target: capped,
      fact,
      kept,
    });
    setLaneTarget((prev) => ({ ...prev, [key]: goal }));
    setPendingCut((prev) => {
      const next = { ...prev };
      if (cut < 1) delete next[key];
      else next[key] = cut;
      return next;
    });
    const detail = {
      note: row.note ?? "",
      physioFields: row.physioFields ?? null,
      siteIds: row.siteIds ?? [],
      siteApplyMode: row.siteApplyMode ?? null,
      siteLaterality: row.siteLaterality,
      paramsLabel: row.paramsLabel ?? "",
      fingerprint: regimeOf(row),
      burnPoolCode: (quota !== row.procedureCode ? quota : null) as string | null,
    };
    const packageQty = need < 1 ? 0 : Math.min(need, Math.max(0, rem));
    setDraft((prev) => {
      const without = prev.filter((d) => !draftMatchesAssigned(d, row, quota));
      if (packageQty < 1) return without;
      return [
        ...without,
        {
          key: existing?.key ?? `${row.procedureCode}-${Date.now()}`,
          procedureCode: row.procedureCode,
          procedureName: row.procedureName,
          qty: packageQty,
          ...detail,
        },
      ];
    });
  }

  function packageRemForAssigned(row: PackageAssignedAgg): number {
    const quota = menuQuotaForAssigned(row);
    const existing = draft.find((d) => draftMatchesAssigned(d, row, quota));
    const own = (draftRemaining.get(quota) ?? 0) + (existing?.qty ?? 0);
    const others = transferRemTotalForSku(row.procedureCode);
    // own already includes the stamped XFER rem when quota is that XFER — avoid double count
    if (isBathTransferQuota(quota)) {
      const stampedRem = draftRemaining.get(quota) ?? 0;
      return own + Math.max(0, others - stampedRem);
    }
    return own + others;
  }

  function bumpLeftoverGoalPlus(line: DraftLine) {
    let quota = line.burnPoolCode || line.procedureCode;
    let rem = draftRemaining.get(quota) ?? 0;
    let nextBurn: string | null = line.burnPoolCode ?? null;
    if (rem < 1) {
      const nextXfer = openTransferForSku(line.procedureCode);
      if (!nextXfer) return false;
      quota = nextXfer;
      rem = draftRemaining.get(nextXfer) ?? 0;
      if (rem < 1) return false;
      nextBurn = nextXfer;
    }
    // free already subtracts this line's qty via unsavedStayAdds — need ≥1 bucket left.
    if (refuseNoStayRoom(line.procedureCode)) return true;
    const nextQty = line.qty + 1;
    setLaneTarget((prev) => ({ ...prev, [line.key]: nextQty }));
    setDraft((prev) =>
      prev.map((d) =>
        d.key === line.key
          ? {
              ...d,
              qty: nextQty,
              burnPoolCode: nextBurn !== line.procedureCode ? nextBurn : d.burnPoolCode,
            }
          : d,
      ),
    );
    return true;
  }

  function bumpLeftoverGoalMinus(line: DraftLine) {
    const nextQty = line.qty - 1;
    if (nextQty < 1) {
      setLaneTarget((prev) => {
        const next = { ...prev };
        delete next[line.key];
        return next;
      });
      setDraft((prev) => prev.filter((d) => d.key !== line.key));
      return;
    }
    setLaneTarget((prev) => ({ ...prev, [line.key]: nextQty }));
    setDraft((prev) =>
      prev.map((d) => (d.key === line.key ? { ...d, qty: nextQty } : d)),
    );
  }

  function paidConfirmLaneKey(code: string, regimeKey: string): string {
    return `${code}:${regimeKey}`;
  }

  /** First unpaid draft for this lane needs confirm once per modal session. */
  function needsFirstPaidConfirm(code: string, regimeKey: string): boolean {
    const key = paidConfirmLaneKey(code, regimeKey);
    const cutKey = extraCutKey(code, regimeKey);
    return needsFirstPaidExtraConfirm({
      acked: paidConfirmAcked.has(key),
      hasUnpaidDraft: extraDraft.some(
        (row) => row.procedureCode === code && regimeOf(row) === regimeKey,
      ),
      hasPendingUnpaid: extraPending.some(
        (row) => row.procedureCode === code && regimeOf(row) === regimeKey,
      ),
      restoringCut: (extraPendingCut[cutKey] ?? 0) > 0,
    });
  }

  function askOrPushPaidExtra(lane: {
    code: string;
    name: string;
    paramsLabel: string;
    regimeKey: string;
    physioFields?: Record<string, unknown> | null;
    siteIds?: string[];
    siteApplyMode?: "TURN" | "TOGETHER" | null;
    siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
  }) {
    if (refuseNoStayRoom(lane.code)) return;
    const free = freeStayAddsForCode(lane.code);
    if (needsFirstPaidConfirm(lane.code, lane.regimeKey)) {
      setPaidConfirmAsk({
        code: lane.code,
        name: lane.name,
        paramsLabel: lane.paramsLabel,
        regimeKey: lane.regimeKey,
        max: Math.max(0, free),
        physioFields: lane.physioFields,
        siteIds: lane.siteIds,
        siteApplyMode: lane.siteApplyMode,
        siteLaterality: lane.siteLaterality,
      });
      return;
    }
    extraPlus(lane.code, lane.name, lane.paramsLabel, lane.regimeKey, {
      note: "",
      physioFields: lane.physioFields,
      siteIds: lane.siteIds,
      siteApplyMode: lane.siteApplyMode,
      siteLaterality: lane.siteLaterality,
    });
  }

  /** One stepper: package while rem>0, then paid extras. */
  function bumpLanePlus(lane: {
    code: string;
    name: string;
    paramsLabel: string;
    regimeKey: string;
    assigned?: PackageAssignedAgg;
    pkgDraft?: DraftLine;
    targetQty: number;
    factQty: number;
    physioFields?: Record<string, unknown> | null;
    siteIds?: string[];
    siteApplyMode?: "TURN" | "TOGETHER" | null;
    siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
  }) {
    const sku = lane.assigned?.procedureCode ?? lane.code;
    if (refuseNoStayRoom(sku)) return;
    if (lane.assigned) {
      const rem = packageRemForAssigned(lane.assigned);
      const goal = currentGoalForAssigned(lane.assigned);
      if (
        lanePlusStep({
          goal,
          fact: lane.assigned.qty,
          packageRemaining: rem,
        }) === "package"
      ) {
        const maxGoal = maxGoalForCode(lane.assigned.procedureCode, lane.assigned.qty);
        if (goal + 1 > maxGoal) {
          refuseNoStayRoom(lane.assigned.procedureCode);
          return;
        }
        applyAssignedGoal(lane.assigned, goal + 1);
        return;
      }
    } else if (lane.pkgDraft) {
      if (bumpLeftoverGoalPlus(lane.pkgDraft)) return;
    }
    askOrPushPaidExtra(lane);
  }

  function bumpLaneMinus(lane: {
    code: string;
    regimeKey: string;
    assigned?: PackageAssignedAgg;
    pkgDraft?: DraftLine;
    extraQty: number;
  }) {
    if (lane.extraQty > 0) {
      extraMinus(lane.code, lane.regimeKey);
      return;
    }
    if (lane.assigned) {
      applyAssignedGoal(lane.assigned, currentGoalForAssigned(lane.assigned) - 1);
      return;
    }
    if (lane.pkgDraft) bumpLeftoverGoalMinus(lane.pkgDraft);
  }

  function peelPaid(code: string, regimeKey: string): boolean {
    const row = extraDraft.find((r) => r.procedureCode === code && regimeOf(r) === regimeKey);
    if (!row) return false;
    setExtraDraft((prev) =>
      prev.flatMap((item) => {
        if (item.key !== row.key) return [item];
        if (item.qty <= 1) return [];
        return [{ ...item, qty: item.qty - 1 }];
      }),
    );
    return true;
  }

  function markRemoveAssigned(row: PackageAssignedAgg) {
    if (row.locked) return;
    const key = assignedKey(row);
    setPendingCancel((prev) => new Set(prev).add(key));
    setLaneTarget((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setDraft((prev) => prev.filter((d) => !draftMatchesAssigned(d, row, menuQuotaForAssigned(row))));
  }

  /** Trash: clear unpaid draft/pending on the lane; also wipe unlocked package if present. */
  function markRemoveLane(lane: {
    code: string;
    regimeKey: string;
    assigned?: PackageAssignedAgg;
    pkgLocked: boolean;
    extraQty: number;
  }) {
    const unpaidQty = lane.extraQty;
    if (
      !canTrashAssignLane({
        hasUnlockedPackage: Boolean(lane.assigned && !lane.pkgLocked),
        unpaidQty,
      })
    ) {
      return;
    }
    if (unpaidQty > 0) {
      setExtraDraft((prev) => clearExtraDraftForLane(prev, lane.code, lane.regimeKey, regimeOf));
      const pendingCount = extraPending.filter(
        (row) => extraCutKey(row.procedureCode, regimeOf(row)) === extraCutKey(lane.code, lane.regimeKey),
      ).length;
      setExtraPendingCut((prev) => cutAllPendingForLane(prev, lane.code, lane.regimeKey, pendingCount));
    }
    if (lane.assigned && !lane.pkgLocked) {
      markRemoveAssigned(lane.assigned);
    }
  }

  function openReplace(fromCode?: string) {
    if (leaveOpenFormAlone(fromCode ?? "")) return;
    const from =
      fromCode && bathFromOptions.some((row) => row.value === fromCode)
        ? fromCode
        : bathFromOptions[0]?.value ?? "";
    setReplaceFrom(from);
    setReplaceBatchId(null);
    setReplaceQty(1);
    setReplaceTo("");
    setReplacePhysio(EMPTY_PHYSIO);
    setReplaceReason("");
    setReplaceOpen(true);
  }

  function selectReplaceTo(code: string) {
    const next = String(code ?? "");
    setReplaceTo(next);
    if (!next) {
      setReplacePhysio(EMPTY_PHYSIO);
      return;
    }
    const name =
      replaceToOptions.find((row) => row.value === next)?.label ?? next;
    setReplacePhysio(gateToPhysio(next, name));
    const cap = Math.max(0, freeStayAddsForCode(next));
    setReplaceQty((prev) => (cap < 1 ? 1 : Math.min(Math.max(1, prev), cap)));
  }

  async function returnUnusedTransfer(quotaCode: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/sanatorium/episodes/${episodeId}/package-assign/transfer-return`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ quotaCode }),
        },
      );
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError({ error: assignSaveMessage(d) }, tc("failed"));
        return;
      }
      showSuccess(tPhysio("replaceReturnOk"));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function submitReplace() {
    if (!replaceFrom || !replaceTo || replaceQty < 1) return;
    const reason = replaceReason.trim();
    if (reason.length < 7) {
      showApiError({ error: replaceReasonToast() });
      return;
    }
    if (refuseWrongSex(replaceTo)) return;
    if (refuseNoStayRoom(replaceTo)) return;
    const free = freeStayAddsForCode(replaceTo);
    const qty = Math.min(replaceQty, free);
    if (qty < 1) return;
    if (qty !== replaceQty) setReplaceQty(qty);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/sanatorium/episodes/${episodeId}/package-assign/transfer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fromCode: replaceFrom,
            toCode: replaceTo,
            qty,
            reason,
          }),
        },
      );
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError({ error: assignSaveMessage(d) }, tc("failed"));
        return;
      }
      const payload = d.data ?? d;
      const quotaCode =
        typeof payload.quotaCode === "string" && payload.quotaCode
          ? payload.quotaCode
          : null;
      const fill = replacePhysio.physioFields?.naftalanFill;
      const fillCode =
        fill === "OTURAQ" || fill === "QURSAQ" || fill === "TAM" ? fill : "TAM";
      const occupancy =
        replacePhysio.hideSitePicker && replacePhysio.siteIds.length === 0
          ? (() => {
              const row = catalog.find((s) => s.code === siteCodeForNaftalanFill(fillCode));
              return row ? [row.id] : [];
            })()
          : replacePhysio.siteIds;
      const assignRes = await fetch(
        `/api/sanatorium/episodes/${episodeId}/package-assign`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lines: [
              {
                procedureCode: replaceTo,
                qty,
                note: replacePhysio.note || reason,
                physioFields: (() => {
                  const base = { ...(replacePhysio.physioFields ?? {}) } as Record<
                    string,
                    unknown
                  >;
                  if (qty <= 1) delete base.bathSequence;
                  return base;
                })(),
                siteIds: occupancy,
                siteApplyMode: replacePhysio.hideSitePicker
                  ? "TOGETHER"
                  : replacePhysio.siteApplyMode,
                siteLaterality: replacePhysio.siteLaterality,
                burnPoolCode: quotaCode,
              },
            ],
          }),
        },
      );
      const assignBody = await assignRes.json().catch(() => ({}));
      if (!assignRes.ok) {
        showApiError({ error: assignSaveMessage(assignBody) }, tc("failed"));
        await refreshBoard();
        onSaved();
        return;
      }
      setReplaceOpen(false);
      setReplaceReason("");
      setReplacePhysio(EMPTY_PHYSIO);
      await refreshBoard();
      onSaved();
    } catch {
      showApiError({ error: tc("failed") }, tc("failed"));
    } finally {
      setBusy(false);
    }
  }

  function catalogPrice(code: string): number | null {
    const n = extraPrices[code];
    return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
  }

  function formatAzn(amount: number | null): string {
    if (amount == null) return "—";
    return `${amount.toFixed(2)} AZN`;
  }

  function extraMinus(code: string, regimeKey: string) {
    if (peelPaid(code, regimeKey)) return;
    const key = extraCutKey(code, regimeKey);
    const pendingCount = extraPending.filter(
      (row) => extraCutKey(row.procedureCode, regimeOf(row)) === key,
    ).length;
    const cut = extraPendingCut[key] ?? 0;
    if (cut >= pendingCount) return;
    setExtraPendingCut((prev) => ({ ...prev, [key]: cut + 1 }));
  }

  function extraPlus(
    code: string,
    name: string,
    paramsLabel: string,
    regimeKey: string,
    detail?: Pick<ExtraDraftLine, "physioFields" | "siteIds" | "siteApplyMode" | "siteLaterality" | "note">,
  ) {
    const key = extraCutKey(code, regimeKey);
    const cut = extraPendingCut[key] ?? 0;
    if (cut > 0) {
      setExtraPendingCut((prev) => {
        const next = { ...prev };
        if (cut <= 1) delete next[key];
        else next[key] = cut - 1;
        return next;
      });
      return;
    }
    if (refuseWrongSex(code)) return;
    // freeStayAdds already includes unpaid extra draft + package goal above fact.
    if (refuseNoStayRoom(code)) return;
    const hit = extraDraft.find(
      (row) => row.procedureCode === code && regimeOf(row) === regimeKey,
    );
    if (hit) {
      setExtraDraft((prev) =>
        prev.map((item) => (item.key === hit.key ? { ...item, qty: item.qty + 1 } : item)),
      );
      return;
    }
    pushPaid(code, name, 1, { paramsLabel, ...detail });
  }

  const stayDayColumns = useMemo(() => stayWindowDays(stayPlan), [stayPlan]);

  const shell = (
    <ModalShell
      open={open}
      title={labels.title}
      onClose={requestClose}
      maxWidthClass={`${MODAL_FULL_FILL_CLASS} overflow-hidden flex flex-col`}
      bodyClassName="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            disabled={busy}
            onClick={requestClose}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={!canSave}
            onClick={() => void save()}
          >
            {labels.save}
          </button>
        </div>
      }
    >
      <div className="relative flex min-h-0 flex-1 flex-col">
      <PackageAssignSeatingOverlay
        open={busy}
        budgetMs={seatingBudgetMs}
        seatingContinued={seatingContinued}
        t={tPhysio}
      />
      {packagePin ? (
        <p className={`mb-2 text-xs ${TEXT_MUTED_CLASS}`}>
          {tPhysio("packageAssignPinnedVersion", { pin: packagePin })}
        </p>
      ) : null}
      {error ? <p role="alert" className="mb-2 text-sm text-red-600">{error}</p> : null}
      {contraAsk && canOverrideContra ? (
        <div className="mb-2 rounded border border-amber-300 bg-amber-50 p-2 text-sm text-[#1E293B]">
          <p className="m-0 font-medium">{tPhysio("packageAssignContraOverrideTitle")}</p>
          <ul className="my-1 list-disc pl-4">
            {(contraAsk.hits.length > 0 ? contraAsk.hits : [{ procedureCode: "", procedureName: "—", bodyParts: [] }]).map((hit) => (
              <li key={`${hit.procedureCode}-${hit.bodyParts.join(",")}`}>
                {hit.procedureName}
                {hit.bodyParts.length > 0
                  ? ` — ${hit.bodyParts.map((part) => tContraParts(part as "BACK")).join(", ")}`
                  : ""}
              </li>
            ))}
          </ul>
          <label className="block text-xs text-[#64748B]" htmlFor="contra-override-reason">
            {tPhysio("packageAssignContraOverrideReason")}
          </label>
          <textarea
            id="contra-override-reason"
            className={`${MODAL_INPUT_CLASS} mt-1 min-h-16 w-full`}
            value={contraAsk.reason}
            onChange={(event) => setContraAsk({ ...contraAsk, reason: event.target.value })}
          />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className={PRIMARY_BUTTON_CLASS}
              disabled={contraAsk.reason.trim().length < MIN_CONTRAINDICATION_OVERRIDE_REASON || busy}
              onClick={() => {
                contraReasonRef.current = contraAsk.reason.trim();
                setContraAsk(null);
                void save();
              }}
            >
              {tPhysio("packageAssignContraOverrideSubmit")}
            </button>
            <button
              type="button"
              className={SECONDARY_BUTTON_CLASS}
              onClick={() => {
                contraReasonRef.current = "";
                setContraAsk(null);
              }}
            >
              {cancelLabel}
            </button>
          </div>
        </div>
      ) : null}
      {softWarn ? (
        <p className="mb-2 text-xs text-amber-700">
          {labels.softWarnPrefix}: {softWarn}
        </p>
      ) : null}
      <div className="grid h-full min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="grid min-h-0 grid-cols-1 gap-3 overflow-hidden md:grid-cols-2">
        <div className="min-h-0 space-y-3 overflow-y-auto pr-1">
          <h4 className="text-sm font-medium">{tPhysio("packageBalanceTitle")}</h4>
          {menuBalances.length === 0 ? (
            <p className={TEXT_MUTED_CLASS}>{labels.emptyLeft}</p>
          ) : (
            <ul className="space-y-1">
              {menuBalances
                .map((b) => {
                const rem = draftRemaining.get(b.procedureCode) ?? b.remaining;
                const picker = needsPicker(b);
                const childTransfers = transferBalances.filter((xfer) => {
                  if (xfer.assignable === false) return false;
                  const parsed = parseTransferQuota(xfer.procedureCode);
                  return parsed?.fromCode === b.procedureCode;
                });
                const envelope = bathTransferEnvelope({
                  sourceQuotaTotal: b.quotaTotal,
                  sourceRemaining: rem,
                  childQuotaTotals: childTransfers.map((xfer) => xfer.quotaTotal),
                });
                return (
                  <li
                    key={b.procedureCode}
                    className="border-b border-slate-100 px-1 py-1.5 text-[0.8125rem]"
                  >
                    <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium leading-tight">{b.procedureName}</div>
                      <p className={`text-[0.6875rem] leading-tight ${TEXT_MUTED_CLASS}`}>
                        {labels.remaining}: {rem} / {b.quotaTotal}
                        {envelope.childTotal > 0
                          ? ` · ${tPhysio("replaceEnvelopeHint", { used: envelope.used, max: envelope.max })}`
                          : ""}
                        {b.isPool
                          ? ` · ${tPhysio("packageAssignPoolHint")}`
                          : b.isQuotaAlias
                            ? ` · ${tPhysio("packageAssignAliasHint")}`
                            : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {b.allowReplace ? (
                        <button
                          type="button"
                          className={`${SECONDARY_BUTTON_CLASS} !px-2 !py-0.5 text-xs`}
                          disabled={busy || rem < 1 || formSlotOpen}
                          title={finishFormTitle}
                          onClick={() => openReplace(b.procedureCode)}
                        >
                          {tPhysio("replaceBaths")}
                        </button>
                      ) : null}
                      {b.fulfillment === "LAB_ORDER" ? null : (
                      <button
                        type="button"
                        className={`${SECONDARY_BUTTON_CLASS} !px-2 !py-0.5 text-xs`}
                        disabled={rem < 1 || busy || formSlotOpen}
                        title={finishFormTitle}
                        onClick={() => fillAll(b.procedureCode)}
                      >
                        {labels.all}
                      </button>
                      )}
                      <button
                        type="button"
                        className={`${PRIMARY_BUTTON_CLASS} !px-2 !py-0.5 text-xs`}
                        disabled={rem < 1 || busy || formSlotOpen}
                        onClick={() => openForm(b.procedureCode)}
                        title={
                          finishFormTitle ??
                          (picker ? labels.pickPoolSku ?? tPhysio("packageAssignPoolHint") : undefined)
                        }
                      >
                        +
                      </button>
                    </div>
                    </div>
                    {childTransfers.length > 0 ? (
                      <ul className="mt-1 space-y-1 border-l-2 border-amber-200 pl-2">
                        {childTransfers.map((xfer) => {
                          const xRem =
                            draftRemaining.get(xfer.procedureCode) ?? xfer.remaining;
                          const sku = bathTransferSku(xfer.procedureCode);
                          return (
                            <li
                              key={xfer.procedureCode}
                              className="flex items-center justify-between gap-2 py-1 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-medium leading-tight">
                                  {xfer.procedureName || sku}
                                </div>
                                <p className={`text-[0.6875rem] leading-tight ${TEXT_MUTED_CLASS}`}>
                                  {labels.remaining}: {xRem} / {xfer.quotaTotal}
                                </p>
                                {(xfer.transfers?.length ?? 0) > 0 &&
                                transferInfoCode === xfer.procedureCode ? (
                                  <ul className={`mt-1 space-y-0.5 text-[0.6875rem] ${TEXT_MUTED_CLASS}`}>
                                    {xfer.transfers!.map((row, index) => (
                                      <li key={`${row.createdAt}-${index}`}>
                                        {bakuDateDisplay(row.createdAt)} · {row.qty} · {row.reason}
                                      </li>
                                    ))}
                                  </ul>
                                ) : null}
                              </div>
                              <div className="flex shrink-0 gap-1">
                                {(xfer.transfers?.length ?? 0) > 0 ? (
                                  <button
                                    type="button"
                                    className={TABLE_ROW_ICON_BTN_CLASS}
                                    aria-label={tPhysio("replaceInfo")}
                                    onClick={() =>
                                      setTransferInfoCode((cur) =>
                                        cur === xfer.procedureCode ? null : xfer.procedureCode,
                                      )
                                    }
                                  >
                                    <Info className="h-3.5 w-3.5" aria-hidden />
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className={`${SECONDARY_BUTTON_CLASS} !px-2 !py-0.5 text-[0.6875rem]`}
                                  disabled={xRem < 1 || busy}
                                  title={tPhysio("replaceReturnUnused")}
                                  onClick={() => void returnUnusedTransfer(xfer.procedureCode)}
                                >
                                  {tPhysio("replaceReturn")}
                                </button>
                                <button
                                  type="button"
                                  className={`${SECONDARY_BUTTON_CLASS} !px-2 !py-0.5 text-[0.6875rem]`}
                                  disabled={xRem < 1 || busy || formSlotOpen}
                                  title={finishFormTitle}
                                  onClick={() => fillAll(xfer.procedureCode)}
                                >
                                  {labels.all}
                                </button>
                                <button
                                  type="button"
                                  className={`${PRIMARY_BUTTON_CLASS} !px-2 !py-0.5 text-[0.6875rem]`}
                                  disabled={xRem < 1 || busy || formSlotOpen}
                                  title={finishFormTitle}
                                  onClick={() => openForm(xfer.procedureCode)}
                                >
                                  +
                                </button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {transferBalances.some((xfer) => {
            const parsed = parseTransferQuota(xfer.procedureCode);
            return (
              xfer.assignable !== false &&
              (!parsed?.fromCode ||
                !menuBalances.some((m) => m.procedureCode === parsed.fromCode))
            );
          }) ? (
            <div className="mt-3">
              <h4 className="text-sm font-medium">{tPhysio("replacedProceduresTitle")}</h4>
              <ul className="space-y-1">
                {transferBalances
                  .filter((xfer) => {
                    const parsed = parseTransferQuota(xfer.procedureCode);
                    return (
                      xfer.assignable !== false &&
                      (!parsed?.fromCode ||
                        !menuBalances.some((m) => m.procedureCode === parsed.fromCode))
                    );
                  })
                  .map((b) => {
                    const rem = draftRemaining.get(b.procedureCode) ?? b.remaining;
                    return (
                      <li
                        key={b.procedureCode}
                        className="flex items-center justify-between gap-2 border-b border-slate-100 px-1 py-1.5 text-[0.8125rem]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium leading-tight">{b.procedureName}</div>
                          <p className={`text-[0.6875rem] leading-tight ${TEXT_MUTED_CLASS}`}>
                            {labels.remaining}: {rem} / {b.quotaTotal}
                          </p>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            className={`${PRIMARY_BUTTON_CLASS} !px-2 !py-0.5 text-xs`}
                            disabled={rem < 1 || busy || formSlotOpen || b.bookable === false}
                            title={
                              b.bookable === false
                                ? tPhysio("packageAssignErrProcedureInactive")
                                : finishFormTitle
                            }
                            onClick={() => openForm(b.procedureCode)}
                          >
                            +
                          </button>
                        </div>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ) : null}
          <div className="pt-3">
            <h4 className="mb-2 text-sm font-medium">{tPhysio("extraProceduresTitle")}</h4>
            <div className="mb-2">
              <CatalogField
                kind="FREE_TEXT"
                label={tPhysio("catalogSearch")}
                value={catalogQuery}
                onChange={(v) => {
                  const next = String(v ?? "");
                  setCatalogQuery(next);
                  if (!next.trim()) setOpenDepts(new Set());
                }}
                options={[]}
                widthPreset="select"
              />
            </div>
            {(() => {
              const q = catalogQuery.trim().toLocaleLowerCase(locale);
              const groups = extraGroups
                .map(([group, items]) => {
                  const visible = !q || group.toLocaleLowerCase(locale).includes(q)
                    ? items
                    : items.filter((item) => item.label.toLocaleLowerCase(locale).includes(q));
                  return [group, visible] as const;
                })
                .filter(([, items]) => items.length > 0);
              if (q && groups.length === 0) {
                return <p className={TEXT_MUTED_CLASS}>{tPhysio("catalogSearchEmpty")}</p>;
              }
              return groups.map(([group, items]) => {
              const deptOpen = q.length > 0 || openDepts.has(group);
              return (
              <div key={group} className="mb-2">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 py-1 text-left text-xs font-semibold text-[#1F4E79]"
                  onClick={() =>
                    setOpenDepts((prev) => {
                      const next = new Set(prev);
                      if (next.has(group)) next.delete(group);
                      else next.add(group);
                      return next;
                    })
                  }
                >
                  <span>{group}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${deptOpen ? "rotate-180" : ""}`}
                    aria-hidden
                  />
                </button>
                {deptOpen ? (
                <ul className="space-y-1">
                  {items.map((item) => (
                    <li
                      key={item.value}
                      className="flex items-center justify-between gap-2 border-b border-slate-100 px-1 py-1.5 text-[0.8125rem]"
                    >
                      <span className="min-w-0 truncate font-medium">{item.label}</span>
                      <button
                        type="button"
                        className={`${PRIMARY_BUTTON_CLASS} !px-2 !py-0.5 text-xs`}
                        disabled={busy || clinicalLock || formSlotOpen}
                        title={finishFormTitle}
                        onClick={() => openCatalogLine(item.value, item.label)}
                      >
                        +
                      </button>
                    </li>
                  ))}
                </ul>
                ) : null}
              </div>
              );
            });
            })()}
          </div>
        </div>

        <div className="relative flex h-full min-h-0 flex-col">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="text-sm font-medium">{tPhysio("assignedReceiptTitle")}</h4>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {(() => {
            type Lane = {
              key: string;
              code: string;
              name: string;
              params: string[];
              paramsLabel: string;
              assigned?: PackageAssignedAgg;
              pkgDraft?: DraftLine;
              /** Board fact F (server assigned qty) — gray circle. */
              factQty: number;
              /** Goal N (stepper) — defaults to F; draft/cut are N−F sync layers. */
              targetQty: number;
              pkgLocked: boolean;
              extraQty: number;
              extraUnit: number | null;
              paidQty: number;
              regimeKey: string;
              physioFields?: Record<string, unknown> | null;
              siteIds?: string[];
              siteApplyMode?: "TURN" | "TOGETHER" | null;
              siteLaterality?: Record<string, "LEFT" | "RIGHT" | "BOTH" | null>;
            };
            const lanes: Lane[] = [];
            const claimedExtra = new Set<string>();
            const usedPending = new Set<string>();
            const usedPaid = new Set<string>();
            const takeExtra = (code: string, regimeKey: string) => {
              const hit = extraDraft.find(
                (row) =>
                  !claimedExtra.has(row.key) &&
                  row.procedureCode === code &&
                  regimeOf(row) === regimeKey,
              );
              if (hit) claimedExtra.add(hit.key);
              return hit;
            };
            const takePending = (code: string, regimeKey: string) => {
              const rows = extraPending.filter(
                (row) =>
                  row.procedureCode === code &&
                  regimeOf(row) === regimeKey &&
                  !usedPending.has(row.id),
              );
              const cut = extraPendingCut[extraCutKey(code, regimeKey)] ?? 0;
              const keep = rows.slice(0, Math.max(0, rows.length - cut));
              for (const row of rows) usedPending.add(row.id);
              return keep;
            };
            const takePaid = (code: string, regimeKey: string) =>
              paidExtras.filter((row) => {
                if (row.procedureCode !== code || regimeOf(row) !== regimeKey || usedPaid.has(row.id)) {
                  return false;
                }
                usedPaid.add(row.id);
                return true;
              });
            const pushLane = (
              code: string,
              name: string,
              regimeKey: string,
              paramsLabel: string,
              params: string[],
              assigned: PackageAssignedAgg | undefined,
              pkgDraft: DraftLine | undefined,
              factQty: number,
              targetQty: number,
              pkgLocked: boolean,
              detail?: Pick<
                ExtraDraftLine,
                "physioFields" | "siteIds" | "siteApplyMode" | "siteLaterality"
              >,
            ) => {
              const extra = takeExtra(code, regimeKey);
              const pending = takePending(code, regimeKey);
              const paid = takePaid(code, regimeKey);
              const unpaidQty = (extra?.qty ?? 0) + pending.length;
              if (factQty < 1 && targetQty < 1 && unpaidQty < 1 && paid.length < 1 && !assigned) return;
              const unit =
                (extra?.amountNet && extra.amountNet > 0 ? extra.amountNet : null) ??
                (pending[0]?.amountNet && pending[0].amountNet > 0 ? pending[0].amountNet : null) ??
                catalogPrice(code);
              const source = detail ?? extra ?? pending[0];
              lanes.push({
                key: assigned ? assignedKey(assigned) : pkgDraft?.key ?? `x:${code}:${regimeKey}`,
                code,
                name,
                params,
                paramsLabel,
                assigned,
                pkgDraft,
                factQty,
                targetQty,
                pkgLocked,
                extraQty: unpaidQty,
                extraUnit: unit,
                paidQty: paid.length,
                regimeKey,
                physioFields: source?.physioFields,
                siteIds: source?.siteIds,
                siteApplyMode: source?.siteApplyMode,
                siteLaterality: source?.siteLaterality,
              });
            };
            for (const row of assigned) {
              const key = assignedKey(row);
              const wiped = pendingCancel.has(key);
              if (wiped && keptOfAssigned(row) < 1) continue;
              const pkgDraft = draft.find((d) => draftMatchesAssigned(d, row, menuQuotaForAssigned(row)));
              const cut = wiped ? row.qty : pendingCut[key] ?? 0;
              const factQty = row.qty;
              const derivedGoal = wiped
                ? keptOfAssigned(row)
                : factQty - cut + (pkgDraft?.qty ?? 0);
              const targetQty = laneTarget[key] ?? derivedGoal;
              pushLane(
                row.procedureCode,
                row.procedureName,
                regimeOf(row),
                row.paramsLabel ?? "",
                paramLinesOf(row.paramsLabel, row.paramsLines),
                row,
                pkgDraft,
                factQty,
                targetQty,
                row.locked,
                row,
              );
            }
            for (const line of leftoverDraft) {
              pushLane(
                line.procedureCode,
                line.procedureName,
                regimeOf(line),
                line.paramsLabel,
                paramLinesOf(line.paramsLabel),
                undefined,
                line,
                0,
                laneTarget[line.key] ?? line.qty,
                false,
                line,
              );
            }
            for (const row of extraDraft) {
              if (claimedExtra.has(row.key)) continue;
              pushLane(
                row.procedureCode,
                row.procedureName,
                regimeOf(row),
                row.paramsLabel,
                paramLinesOf(row.paramsLabel),
                undefined,
                undefined,
                0,
                0,
                false,
                row,
              );
            }
            for (const row of [...extraPending, ...paidExtras]) {
              if (usedPending.has(row.id) || usedPaid.has(row.id)) continue;
              const regimeKey = regimeOf(row);
              if (lanes.some((lane) => lane.code === row.procedureCode && lane.regimeKey === regimeKey)) continue;
              pushLane(
                row.procedureCode,
                row.procedureName,
                regimeKey,
                "",
                [],
                undefined,
                undefined,
                0,
                0,
                false,
              );
            }
            if (lanes.length === 0) {
              return <p className={TEXT_MUTED_CLASS}>{labels.emptyRight}</p>;
            }
            const stepper = (
              qty: number,
              onMinus: () => void,
              onPlus: () => void,
              plusDisabled: boolean,
              minusDisabled = false,
            ) => (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  className={`${TABLE_ROW_ICON_BTN_CLASS} !h-6 !w-6`}
                  disabled={busy || qty < 1 || minusDisabled}
                  onClick={onMinus}
                  aria-label={labels.qtyDown ?? "−1"}
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden />
                </button>
                <span className="w-6 text-center tabular-nums">{qty}</span>
                <button
                  type="button"
                  className={`${TABLE_ROW_ICON_BTN_CLASS} !h-6 !w-6`}
                  disabled={busy || plusDisabled}
                  onClick={onPlus}
                  aria-label={labels.qtyUp ?? "+1"}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                </button>
              </div>
            );
            // Same order as stay grid: first added (assigned.addedAt), then name.
            lanes.sort((a, b) => {
              const ta = a.assigned?.addedAt ?? "9999";
              const tb = b.assigned?.addedAt ?? "9999";
              if (ta !== tb) return ta.localeCompare(tb);
              return a.name.localeCompare(b.name) || a.regimeKey.localeCompare(b.regimeKey);
            });
            return (
              <>
              <ul className="space-y-2">
                {lanes.map((lane) => {
                  const saxlaNo = lane.pkgDraft
                    ? saxlaOrderByDraftKey.get(lane.pkgDraft.key)
                    : undefined;
                  const kept = lane.assigned ? keptOfAssigned(lane.assigned) : 0;
                  const totalGoal = lane.targetQty + lane.extraQty;
                  /** Seated on board: package fact + unpaid extras + paid extras. */
                  const packageSeated = lane.assigned?.seatedQty ?? lane.factQty;
                  const seatedTotal = packageSeated + lane.extraQty + lane.paidQty;
                  const minusFloor = lane.assigned ? kept : 0;
                  const targetMinusDisabled = laneMinusDisabled({
                    unpaidQty: lane.extraQty,
                    totalGoal,
                    minusFloor,
                  });
                  const targetPlusDisabled = lanePlusDisabled({
                    freeStayAdds: freeStayAddsForCode(lane.code),
                  });
                  return (
                    <li
                      key={lane.key}
                      id={`assign-lane-${lane.code}:${lane.regimeKey}`}
                      className={`${CARD_CONTAINER_CLASS} px-3 py-2 text-[0.8125rem] ${
                        planFocus === `${lane.code}:${lane.regimeKey}` ? "ring-2 ring-[#1F4E79]" : ""
                      }`}
                    >
                      <div className="mb-1 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium">
                            {saxlaNo != null ? (
                              <span
                                className={`mr-1.5 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded bg-[#E8EEF4] px-1 text-[0.6875rem] font-semibold tabular-nums ${TEXT_MUTED_CLASS}`}
                              >
                                {saxlaNo}
                              </span>
                            ) : null}
                            {lane.name}
                          </div>
                          {lane.params.map((line) => (
                            <p key={line} className={`text-xs leading-snug ${TEXT_MUTED_CLASS}`}>
                              {line}
                            </p>
                          ))}
                          {(lane.assigned?.doneQty ?? 0) > 0 ? (
                            <p className={`text-xs leading-snug ${TEXT_MUTED_CLASS}`}>
                              {tPhysio("doneOnCard", { count: lane.assigned?.doneQty ?? 0 })}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <span
                            className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-[#E8EEF4] px-1.5 text-[0.6875rem] font-semibold tabular-nums ${TEXT_MUTED_CLASS}`}
                            title={tPhysio("packageAssignOnPlan")}
                            aria-label={tPhysio("packageAssignFactAria", { count: seatedTotal })}
                          >
                            {seatedTotal}
                          </span>
                          {canTrashAssignLane({
                            hasUnlockedPackage: Boolean(lane.assigned && !lane.pkgLocked),
                            unpaidQty: lane.extraQty,
                          }) ? (
                            <button
                              type="button"
                              className={`${TABLE_ROW_ICON_BTN_CLASS} !h-6 !w-6`}
                              disabled={busy}
                              onClick={() => markRemoveLane(lane)}
                              aria-label={labels.delete}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden />
                            </button>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex items-center justify-end gap-2 py-1">
                        {stepper(
                          totalGoal,
                          () => bumpLaneMinus(lane),
                          () => bumpLanePlus(lane),
                          targetPlusDisabled,
                          targetMinusDisabled,
                        )}
                        {lane.paidQty > 0 ? (
                          <span
                            className="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-[#D4A017] px-1.5 text-[0.6875rem] font-semibold tabular-nums text-[#1A1A1A] ring-1 ring-[#1F4E79]/40"
                            title={tPhysio("stayPlanPaid")}
                            aria-label={`${tPhysio("paidLine")}: ${lane.paidQty}`}
                          >
                            {lane.paidQty}
                          </span>
                        ) : null}
                      </div>
                      <div className={`flex items-center justify-between gap-2 py-0.5 text-xs ${TEXT_MUTED_CLASS}`}>
                        <span>{tPhysio("fromPackage")}</span>
                        <span
                          className="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-[#1F4E79] px-1.5 text-[0.6875rem] font-semibold tabular-nums text-white ring-1 ring-white"
                          title={tPhysio("stayPlanPackage")}
                          aria-label={`${tPhysio("fromPackage")}: ${packageSeated}`}
                        >
                          {packageSeated}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 py-1">
                        <span className={TEXT_MUTED_CLASS}>{tPhysio("extraLine")}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-right text-xs tabular-nums whitespace-nowrap">
                            {lane.extraUnit == null ? "—" : lane.extraUnit.toFixed(2)}
                            <span className={TEXT_MUTED_CLASS}> · </span>
                            {lane.extraUnit == null ? "—" : (lane.extraUnit * lane.extraQty).toFixed(2)}
                          </span>
                          <span
                            className="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-[#C0392B] px-1.5 text-[0.6875rem] font-semibold tabular-nums text-white ring-1 ring-white"
                            title={tPhysio("stayPlanUnpaidExtra")}
                            aria-label={`${tPhysio("extraLine")}: ${lane.extraQty}`}
                          >
                            {lane.extraQty}
                          </span>
                        </div>
                      </div>
                      {masseurOptions[lane.code]?.length && !lane.pkgLocked ? (
                        <div className="max-w-xs py-1">
                          <CatalogField
                            kind="SEARCHABLE"
                            label={tPhysio("masseurLabel")}
                            value={masseurByCode[lane.code] ?? ""}
                            onChange={(value) =>
                              setMasseurByCode((prev) => ({
                                ...prev,
                                [lane.code]: String(value ?? ""),
                              }))
                            }
                            options={[
                              { value: "", label: tPhysio("masseurAny") },
                              ...(masseurOptions[lane.code] ?? []).map((person) => ({
                                value: person.id,
                                label: person.fullName,
                              })),
                            ]}
                            widthPreset="select"
                          />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              </>
            );
          })()}
          </div>
          <p className="shrink-0 border-t border-slate-200 pt-3 text-right text-lg font-semibold">
            {tPhysio("amountDue")}: {(extraDraftTotal + extraPendingTotal).toFixed(2)} AZN
          </p>
          {formBurnPool || formCode ? (
            <div className="absolute inset-0 z-10 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-start justify-between gap-2">
                <h4 className="min-w-0 flex-1 font-medium">
                  {formBurnPool && !formCode
                    ? balances.find((b) => b.procedureCode === formBurnPool)?.procedureName ??
                      formBurnPool
                    : formName}
                </h4>
                {formCode ? (
                  <label className="flex shrink-0 items-center gap-1 text-xs">
                    {labels.qty}
                    <input
                      className={`${MODAL_INPUT_CLASS} w-[5ch]`}
                      type="number"
                      min={1}
                      max={Math.max(0, freeStayAddsForCode(formCode))}
                      title={tPhysio("staySeatMaxHint", {
                        max: freeStayAddsForCode(formCode),
                      })}
                      value={formQty}
                      onChange={(e) => {
                        const raw = Number(e.target.value) || 1;
                        const cap = Math.max(0, freeStayAddsForCode(formCode));
                        if (cap < 1) {
                          setFormQty(1);
                          return;
                        }
                        const n = Math.min(cap, Math.max(1, raw));
                        setFormQty(n);
                        if (n <= 1) {
                          setFormPhysio((prev) => {
                            const physioFields = { ...(prev.physioFields ?? {}) };
                            delete physioFields.bathSequence;
                            return { ...prev, physioFields };
                          });
                        }
                      }}
                    />
                  </label>
                ) : null}
              </div>
              {formCode && masseurOptions[formCode]?.length ? (
                <div className="mb-2 max-w-xs">
                  <CatalogField
                    kind="SEARCHABLE"
                    label={tPhysio("masseurLabel")}
                    value={masseurByCode[formCode] ?? ""}
                    onChange={(value) =>
                      setMasseurByCode((prev) => ({
                        ...prev,
                        [formCode]: String(value ?? ""),
                      }))
                    }
                    options={[
                      { value: "", label: tPhysio("masseurAny") },
                      ...(masseurOptions[formCode] ?? []).map((person) => ({
                        value: person.id,
                        label: person.fullName,
                      })),
                    ]}
                    widthPreset="select"
                  />
                </div>
              ) : null}
              {formBurnPool && poolSkuOptions.length > 1 ? (
                <div className="mb-2 max-w-xs">
                  <CatalogField
                    kind="SEARCHABLE"
                    label={labels.pickPoolSku ?? "Procedure"}
                    value={formCode ?? ""}
                    onChange={(v) => selectPoolSku(String(v ?? ""))}
                    options={poolSkuOptions}
                    widthPreset="select"
                  />
                </div>
              ) : null}
              {formLane === "extra" && formCode ? (
                <p className="mb-2 text-[0.8125rem] font-medium text-[#2C3E50]">
                  {tPhysio("price")}: {formatAzn(catalogPrice(formCode))}
                  {" · "}
                  {tPhysio("extrasDraftTotal")}:{" "}
                  {formatAzn(
                    catalogPrice(formCode) == null
                      ? null
                      : catalogPrice(formCode)! * Math.max(1, formQty),
                  )}
                </p>
              ) : null}
              {formCode && !formIsStudy ? (
                <>
                  <div className="mb-3">
                    <PhysioSiteChips
                      value={formPhysio}
                      catalog={catalog}
                      programs={programs}
                      substances={substances}
                      locale={locale}
                      editable
                      compact
                      sessionQty={formQty}
                      labels={physioLabels}
                      onSitesChange={(siteIds) =>
                        setFormPhysio((prev) => ({ ...prev, siteIds }))
                      }
                      onModeChange={(siteApplyMode) =>
                        setFormPhysio((prev) => ({ ...prev, siteApplyMode }))
                      }
                      onNoteBlur={(note) => setFormPhysio((prev) => ({ ...prev, note }))}
                      onLateralityChange={(siteId, laterality) =>
                        setFormPhysio((prev) => ({
                          ...prev,
                          siteLaterality: { ...prev.siteLaterality, [siteId]: laterality },
                        }))
                      }
                      onFieldsChange={(physioFields) =>
                        setFormPhysio((prev) => ({ ...prev, physioFields }))
                      }
                      hideFields={
                        formCode && /NAFTALAN|VANN|BATH/i.test(formCode)
                          ? ["DAY_BLOCK", "BATH_SEQUENCE"]
                          : []
                      }
                    />
                  </div>
                </>
              ) : !formCode ? (
                <p className={`mb-3 text-xs ${TEXT_MUTED_CLASS}`}>
                  {labels.pickPoolSku ?? tPhysio("packageAssignPoolHint")}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  onClick={closeForm}
                >
                  {cancelLabel}
                </button>
                <button
                  type="button"
                  className={PRIMARY_BUTTON_CLASS}
                  disabled={!formCode}
                  onClick={addDraft}
                >
                  {labels.addToDraft}
                </button>
              </div>
            </div>
          ) : null}

          {replaceOpen ? (
            <div className="absolute inset-0 z-20 overflow-y-auto rounded-lg border border-amber-200 bg-amber-50 p-3">
              <h4 className="mb-2 font-medium">{tPhysio("replacedProceduresTitle")}</h4>
              <div className="mb-2 max-w-xs">
                <CatalogField
                  kind="SEARCHABLE"
                  label={tPhysio("replaceBathsFrom")}
                  value={replaceFrom}
                  onChange={(v) => setReplaceFrom(String(v ?? ""))}
                  options={bathFromOptions}
                  widthPreset="select"
                />
              </div>
              <div className="mb-2 max-w-xs">
                <CatalogField
                  kind="SEARCHABLE"
                  label={tPhysio("replaceBathsTo")}
                  value={replaceTo}
                  onChange={(v) => selectReplaceTo(String(v ?? ""))}
                  options={replaceToOptions}
                  widthPreset="select"
                />
              </div>
              <label className="mb-3 block text-xs">
                {tPhysio("replaceBathsQty")}
                <input
                  className={`${MODAL_INPUT_CLASS} mt-1 w-[6ch]`}
                  type="number"
                  min={1}
                  max={Math.max(
                    0,
                    replaceTo ? freeStayAddsForCode(replaceTo) : staySeatMax,
                  )}
                  title={tPhysio("staySeatMaxHint", {
                    max: replaceTo ? freeStayAddsForCode(replaceTo) : staySeatMax,
                  })}
                  value={replaceQty}
                  onChange={(e) => {
                    const raw = Number(e.target.value) || 1;
                    const cap = Math.max(
                      0,
                      replaceTo ? freeStayAddsForCode(replaceTo) : staySeatMax,
                    );
                    if (cap < 1) {
                      setReplaceQty(1);
                      return;
                    }
                    setReplaceQty(Math.min(cap, Math.max(1, raw)));
                  }}
                />
              </label>
              {replaceTo ? (
                <div className="mb-3">
                  <PhysioSiteChips
                    value={replacePhysio}
                    catalog={catalog}
                    programs={programs}
                    substances={substances}
                    locale={locale}
                    editable
                    compact
                    sessionQty={replaceQty}
                    labels={physioLabels}
                    onSitesChange={(siteIds) =>
                      setReplacePhysio((prev) => ({ ...prev, siteIds }))
                    }
                    onModeChange={(siteApplyMode) =>
                      setReplacePhysio((prev) => ({ ...prev, siteApplyMode }))
                    }
                    onNoteBlur={(note) => setReplacePhysio((prev) => ({ ...prev, note }))}
                    onLateralityChange={(siteId, laterality) =>
                      setReplacePhysio((prev) => ({
                        ...prev,
                        siteLaterality: { ...prev.siteLaterality, [siteId]: laterality },
                      }))
                    }
                    onFieldsChange={(physioFields) =>
                      setReplacePhysio((prev) => ({ ...prev, physioFields }))
                    }
                    hideFields={
                      /NAFTALAN|VANN|BATH/i.test(replaceTo)
                        ? ["DAY_BLOCK", "BATH_SEQUENCE"]
                        : []
                    }
                  />
                </div>
              ) : null}
              <p className={`mb-2 text-xs ${TEXT_MUTED_CLASS}`}>{todayBakuYmd()}</p>
              <div className="mb-3 max-w-xs">
                <CatalogField
                  kind="FREE_TEXT"
                  label={`${tPhysio("replaceBathsReason")} *`}
                  value={replaceReason}
                  onChange={(v) => setReplaceReason(String(v ?? ""))}
                  options={[]}
                />
                <p
                  className={`mt-1 text-[0.6875rem] ${
                    replaceReason.trim().length > 0 && replaceReason.trim().length < 7
                      ? "text-red-600"
                      : TEXT_MUTED_CLASS
                  }`}
                >
                  {tPhysio("replaceBathsReasonHint")}
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  disabled={busy}
                  onClick={() => clearReplaceState()}
                >
                  {cancelLabel}
                </button>
                <button
                  type="button"
                  className={PRIMARY_BUTTON_CLASS}
                  disabled={busy || !replaceFrom || !replaceTo || replaceReason.trim().length < 7}
                  title={
                    replaceReason.trim().length < 7
                      ? tPhysio("replaceBathsReasonHint")
                      : undefined
                  }
                  onClick={() => void submitReplace()}
                >
                  {tPhysio("replaceBaths")}
                </button>
              </div>
            </div>
          ) : null}
        </div>
        </div>
        {stayPlan.marks.length === 0 ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {saveOutcome && saveOutcome.misses.length > 0 ? (
              <AssignSaveOutcomePanel
                outcome={saveOutcome}
                onShowLoad={() => setSaveOutcome(null)}
                onFocusMiss={(procedureCode) => focusMissProcedure(procedureCode)}
                onReseat={() => void save()}
                t={(key, values) => tPhysio(key, values)}
              />
            ) : (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 overflow-auto">
                  <ProcedureLoadMatrixView
                    matrix={loadMatrix}
                    dayColumns={stayDayColumns.length ? stayDayColumns : undefined}
                    matchStayWidth={stayDayColumns.length > 0}
                    ownScroll={false}
                    showLegend={false}
                    emptyLabel={tPhysio("procedureLoadEmpty")}
                    legendLow={tPhysio("procedureLoadLow")}
                    legendHigh={tPhysio("procedureLoadHigh")}
                  />
                </div>
                <div className={`mt-2 flex shrink-0 items-center gap-2 text-[0.6875rem] tabular-nums ${TEXT_MUTED_CLASS}`}>
                  <span>{tPhysio("procedureLoadLow")}</span>
                  <div className="flex h-2 flex-1 overflow-hidden rounded">
                    {Array.from({ length: 10 }, (_, i) => (
                      <div
                        key={i}
                        className="flex-1"
                        style={{ background: procedureLoadLevelColor(i) }}
                      />
                    ))}
                  </div>
                  <span>{tPhysio("procedureLoadHigh")}</span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-auto">
              <StayDayGrid
                plan={stayPlan}
                dayColumns={stayDayColumns}
                ownScroll={false}
                showLegend={false}
                blockOrder={stayPlanBlockOrder}
                focusKey={planFocus}
                onFocus={(procedureCode, regimeKey) => {
                  const key = `${procedureCode}:${regimeKey}`;
                  setPlanFocus(key);
                  document.getElementById(`assign-lane-${key}`)?.scrollIntoView({ block: "nearest" });
                }}
                emptyLabel={tPhysio("stayPlanEmpty")}
                openLabel={tPhysio("stayPlanOpen")}
                noonLabel={tPhysio("stayPlanNoon")}
                legendPackage={tPhysio("stayPlanPackage")}
                legendUnpaidExtra={tPhysio("stayPlanUnpaidExtra")}
                legendPaid={tPhysio("stayPlanPaid")}
                legendDone={tPhysio("stayPlanDone")}
              />
              {saveOutcome && saveOutcome.misses.length > 0 ? (
                <AssignSaveOutcomePanel
                  outcome={saveOutcome}
                  onShowLoad={() => setSaveOutcome(null)}
                  onFocusMiss={(procedureCode) => focusMissProcedure(procedureCode)}
                  onReseat={() => void save()}
                  t={(key, values) => tPhysio(key, values)}
                />
              ) : (
                <ProcedureLoadMatrixView
                  matrix={loadMatrix}
                  dayColumns={stayDayColumns}
                  matchStayWidth
                  ownScroll={false}
                  showLegend={false}
                  hideDayHeaders
                  excludeCodes={new Set(stayPlan.marks.map((m) => m.procedureCode))}
                  emptyLabel={tPhysio("procedureLoadAllAssigned")}
                  legendLow={tPhysio("procedureLoadLow")}
                  legendHigh={tPhysio("procedureLoadHigh")}
                />
              )}
            </div>
            <div className="mt-2 flex shrink-0 flex-col gap-1.5 text-xs text-[#1E293B]">
              <div className={`flex items-center gap-2 text-[0.6875rem] tabular-nums ${TEXT_MUTED_CLASS}`}>
                <span>{tPhysio("procedureLoadLow")}</span>
                <div className="flex h-2 flex-1 overflow-hidden rounded">
                  {Array.from({ length: 10 }, (_, i) => (
                    <div
                      key={i}
                      className="flex-1"
                      style={{ background: procedureLoadLevelColor(i) }}
                    />
                  ))}
                </div>
                <span>{tPhysio("procedureLoadHigh")}</span>
              </div>
              <p className="m-0 flex flex-wrap gap-3">
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full ${STAY_PLAN_MONEY_DOT_CLASS.package}`}
                  />
                  {tPhysio("stayPlanPackage")}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full ${STAY_PLAN_MONEY_DOT_CLASS.unpaidExtra}`}
                  />
                  {tPhysio("stayPlanUnpaidExtra")}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full ${STAY_PLAN_MONEY_DOT_CLASS.paid}`}
                  />
                  {tPhysio("stayPlanPaid")}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full bg-[#1F4E79] ring-1 ring-white ${STAY_PLAN_DONE_RING_CLASS}`}
                  />
                  {tPhysio("stayPlanDone")}
                </span>
              </p>
            </div>
          </div>
        )}
      </div>
      <PackageAssignUnseatedLedger
        misses={unseatedLedger}
        title={tPhysio("packageAssignUnplacedTitle")}
        procedureNamesByCode={procedureNamesByCode}
        t={(key, values) => tPhysio(key, values)}
      />
      </div>
    </ModalShell>
  );
  function answerCheckout(place: boolean) {
    const ask = checkoutAsk;
    setCheckoutAsk(null);
    setBusy(true);
    void (async () => {
      try {
        if (!ask) return;
        if (place && ask.names.length > 0) {
          const left: Array<{ procedureName?: string; procedureCode?: string }> = [];
          if (ask.package) {
            const res = await fetch(`/api/sanatorium/episodes/${episodeId}/package-assign`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ checkoutMorning: true, lines: [] }),
            });
            const body = await res.json().catch(() => ({}));
            const payload = body.data ?? body;
            if (!res.ok) showApiError({ error: assignSaveMessage(body) }, tc("saveFailed"));
            else if (Array.isArray(payload.misses)) left.push(...payload.misses);
          }
          if (ask.extras) {
            const res = await fetch(`/api/sanatorium/episodes/${episodeId}/extras-prescribe`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ checkoutMorning: true, lines: [] }),
            });
            const body = await res.json().catch(() => ({}));
            const payload = body.data ?? body;
            if (!res.ok) showApiError({ error: assignSaveMessage(body) }, tc("saveFailed"));
            else if (Array.isArray(payload.misses)) left.push(...payload.misses);
          }
          const leftNames = [
            ...new Set(
              left
                .map((row) => row.procedureName || row.procedureCode)
                .filter((name): name is string => Boolean(name)),
            ),
          ].join(", ");
          if (left.length > 0) {
            // One checkout leftover toast — not Saxla per-SKU prose via placeMissText.
            showApiError({
              error: leftNames
                ? tPhysio("packageAssignCheckoutNoonLeft", { names: leftNames })
                : tPhysio("packageAssignNotPlacedTotal", { count: left.length }),
            });
          }
        } else {
          if (ask.package) {
            await fetch(`/api/sanatorium/episodes/${episodeId}/package-assign`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ releaseUnseated: true, lines: [] }),
            });
          }
          if (ask.extras) {
            await fetch(`/api/sanatorium/episodes/${episodeId}/extras-prescribe`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ releaseHeld: true, lines: [] }),
            });
          }
        }
        await refreshBoard();
        onSaved();
      } catch {
        showApiError({ error: tc("saveFailed") });
      } finally {
        setBusy(false);
      }
    })();
  }
  const discard = (
    <ModalShell
      open={discardOpen}
      title={tPhysio("packageAssignDiscardTitle")}
      onClose={() => setDiscardOpen(false)}
      overlayZClass="z-[400]"
      maxWidthClass="max-w-md"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() => {
              setDiscardOpen(false);
              clearPackageAssignDraft(episodeId);
              setSaveOutcome(null);
              onClose();
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={busy}
            onClick={() => {
              setDiscardOpen(false);
              void save(startOpen ? { date: startDate, hm: startHm } : undefined);
            }}
          >
            {labels.save}
          </button>
        </div>
      }
    >
      <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{tPhysio("packageAssignDiscardBody")}</p>
    </ModalShell>
  );
  const startAsk = (
    <ModalShell
      open={startOpen}
      title={tPhysio("packageAssignStartTitle")}
      onClose={() => {
        setStartOpen(false);
        setPendingBathLayout(null);
      }}
      overlayZClass="z-[400]"
      maxWidthClass="max-w-md"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() => {
              setStartOpen(false);
              setPendingBathLayout(null);
            }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={busy || !startDate || !startHm}
            onClick={() => {
              const layout = pendingBathLayout ?? "continue";
              setPendingBathLayout(null);
              setStartOpen(false);
              void save({ date: startDate, hm: startHm }, layout);
            }}
          >
            {labels.save}
          </button>
        </div>
      }
    >
      <p className={`mb-3 text-sm ${TEXT_MUTED_CLASS}`}>{tPhysio("packageAssignStartHint")}</p>
      <div className="flex flex-wrap items-end gap-3">
        <DatePicker
          label={tPhysio("packageAssignStartDate")}
          value={startDate}
          onChange={(iso) => {
            const today = todayBakuYmd();
            const yesterday = addBakuDays(today, -1);
            if (iso && iso < yesterday) {
              showApiError({ error: tPhysio("packageAssignErrStartBeforeYesterday") });
              return;
            }
            if (iso && iso < today && (courseStarted || assigned.length > 0)) {
              showApiError({ error: tPhysio("packageAssignErrStartNotEmpty") });
              return;
            }
            setStartDate(iso);
          }}
          placeholder={tc("datePlaceholder")}
          openCalendarLabel={tc("openCalendar")}
        />
        <div className="w-28">
          <CatalogField
            kind="CLOSED_SMALL"
            label={tPhysio("packageAssignStartHour")}
            value={startHm}
            onChange={(value) => setStartHm(String(value ?? "09:00"))}
            options={saxlaHalfHourStartOptions(saxlaDayStartHour, saxlaDayEndHour).map((hm) => ({
              value: hm,
              label: hm,
            }))}
          />
        </div>
      </div>
    </ModalShell>
  );
  const holesAsk = (
    <ModalShell
      open={holesAskOpen}
      title={tPhysio("packageAssignHolesAskTitle")}
      onClose={() => {
        setHolesAskOpen(false);
        setPendingSaveStart(undefined);
      }}
      overlayZClass="z-[400]"
      maxWidthClass="max-w-md"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() => {
              setHolesAskOpen(false);
              setPendingSaveStart(undefined);
            }}
          >
            {tc("cancel")}
          </button>
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            disabled={busy}
            onClick={() => {
              setHolesAskOpen(false);
              const start = pendingSaveStart === undefined ? undefined : pendingSaveStart ?? undefined;
              setPendingSaveStart(undefined);
              void saveWithLayout(start ?? undefined, "continue");
            }}
          >
            {tPhysio("packageAssignHolesContinue")}
          </button>
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={busy}
            onClick={() => {
              setHolesAskOpen(false);
              const start = pendingSaveStart === undefined ? undefined : pendingSaveStart ?? undefined;
              setPendingSaveStart(undefined);
              void saveWithLayout(start ?? undefined, "fresh");
            }}
          >
            {tPhysio("packageAssignHolesFresh")}
          </button>
        </div>
      }
    >
      <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{tPhysio("packageAssignHolesAskBody")}</p>
    </ModalShell>
  );

  const checkout = (
    <ModalShell
      open={checkoutAsk != null}
      title={tPhysio("packageAssignCheckoutAskTitle")}
      onClose={() => answerCheckout(false)}
      overlayZClass="z-[400]"
      maxWidthClass="max-w-md"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() => answerCheckout(false)}
          >
            {tPhysio("packageAssignCheckoutAskNo")}
          </button>
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={busy}
            onClick={() => answerCheckout(true)}
          >
            {tPhysio("packageAssignCheckoutAskYes")}
          </button>
        </div>
      }
    >
      <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{tPhysio("packageAssignCheckoutAskBody")}</p>
    </ModalShell>
  );
  const paidConfirm = (
    <ModalShell
      open={paidConfirmAsk != null}
      title={tPhysio("packageAssignPaidConfirmTitle")}
      onClose={() => setPaidConfirmAsk(null)}
      overlayZClass="z-[400]"
      maxWidthClass="max-w-md"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() => setPaidConfirmAsk(null)}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={busy || paidConfirmAsk == null}
            onClick={() => {
              const ask = paidConfirmAsk;
              if (!ask) return;
              const key = paidConfirmLaneKey(ask.code, ask.regimeKey);
              setPaidConfirmAcked((prev) => new Set(prev).add(key));
              setPaidConfirmAsk(null);
              if (ask.paidQty && ask.paidQty > 0) {
                pushPaid(ask.code, ask.name, ask.paidQty, {
                  note: ask.note ?? "",
                  physioFields: ask.physioFields,
                  siteIds: ask.siteIds,
                  siteApplyMode: ask.siteApplyMode,
                  siteLaterality: ask.siteLaterality,
                  paramsLabel: ask.paramsLabel,
                });
                closeForm();
                return;
              }
              extraPlus(ask.code, ask.name, ask.paramsLabel, ask.regimeKey, {
                note: "",
                physioFields: ask.physioFields,
                siteIds: ask.siteIds,
                siteApplyMode: ask.siteApplyMode,
                siteLaterality: ask.siteLaterality,
              });
            }}
          >
            {tPhysio("packageAssignPaidConfirmOk")}
          </button>
        </div>
      }
    >
      <p className={`text-sm ${TEXT_MUTED_CLASS}`}>
        {paidConfirmAsk?.paidQty && paidConfirmAsk.paidQty > 0
          ? tPhysio("packageAssignPaidOverflowBody", {
              name: paidConfirmAsk.name,
              inPackage: paidConfirmAsk.inPackage ?? 0,
              paid: paidConfirmAsk.paidQty,
            })
          : tPhysio("packageAssignPaidConfirmBody", {
              name: paidConfirmAsk?.name ?? "",
              max: paidConfirmAsk?.max ?? 0,
            })}
      </p>
    </ModalShell>
  );
  const tree = (
    <>
      {shell}
      {discard}
      {holesAsk}
      {startAsk}
      {checkout}
      {paidConfirm}
    </>
  );
  if (typeof document === "undefined") return tree;
  return createPortal(tree, document.body);
}
