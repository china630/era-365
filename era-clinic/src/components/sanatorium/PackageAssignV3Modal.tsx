"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  CatalogField,
  DANGER_BUTTON_CLASS,
  MODAL_FOOTER_OUTLINE_CLASS,
  MODAL_FOOTER_PRIMARY_CLASS,
  MODAL_INPUT_CLASS,
  ModalFooter,
  ModalShell,
  DatePicker,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TABLE_ROW_ICON_BTN_CLASS,
  TEXT_DANGER_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
  showWarning,
} from "@era/satellite-kit/ui";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { useClinicAuth } from "@/hooks/useClinicAuth";
import type { ProcedureLoadMatrix } from "@/domain/planning/procedure-load-matrix";
import { procedureLoadLevelColor } from "@/domain/planning/procedure-load-matrix";
import {
  PhysioSiteChips,
  type PhysioCatalogListItem,
  type PhysioCatalogSite,
  type PhysioChipsValue,
} from "@/components/physio/PhysioSiteChips";
import { buildPhysioChipsLabels } from "@/components/physio/physio-chips-labels";
import { inferPhysioTypeGate } from "@/domain/physio/physio-type-gate";
import { isBakuSundayYmd, stayMonthSpans, stayMonthTitle, stayWeekdayShort, stayWindowDays } from "@/domain/sanatorium/stay-day-axis";
import { PackageAssignSeatingOverlay } from "@/components/sanatorium/PackageAssignSeatingOverlay";
import { AssignSaveOutcomePanel, type AssignSaveOutcomeState } from "@/components/sanatorium/AssignSaveOutcomePanel";
import { PackageAssignUnseatedLedger } from "@/components/sanatorium/PackageAssignUnseatedLedger";
import { PACKAGE_ASSIGN_SEATING_BUDGET_MS_DEFAULT } from "@/domain/sanatorium/package-assign-seating-budget-default";
import {
  buildPackageAssignPlacedLines,
  type AssignToastLine,
  type AssignToastMiss,
} from "@/lib/package-assign-toasts";
import { mergeUnseatedLedgerMisses } from "@/lib/package-assign-unseated-ledger";
import { placedLaterWarningToastText } from "@/lib/placed-later-warnings";
import { addBakuDays, todayBakuYmd } from "@/lib/baku-day";
import {
  defaultSaxlaDialogStart,
  formatSaxlaHm,
  saxlaHalfHourStartOptions,
  type SaxlaClinicDay,
} from "@/domain/planning/saxla-start-hm";
import { sortStayPlanRows, stayPlanRowStartsBlock } from "@/domain/sanatorium/stay-plan-row-order";
import { bathTransferEnvelope, bathTransferSku, isBathTransferQuota, parseTransferQuota } from "@/domain/sanatorium/package-assign-quota";
import {
  SEAT_DOT_HOVER_MS,
  assignCardState,
  assignMinusKind,
  assignPlusKind,
  canMoveSeatSlot,
  extraPriceLine,
  seatDetailReadOnly,
  seatFact,
  dayColumnTone,
  extraDepartmentGroups,
  unpaidAmountDue,
} from "@/domain/sanatorium/package-assign-v3-view";
import { STAY_PLAN_DONE_RING_CLASS, STAY_PLAN_MONEY_DOT_CLASS, stayPlanDotClass } from "@/components/sanatorium/stay-plan-mark-tone";

const MODAL_FULL_FILL_CLASS =
  "max-w-[min(99vw,1680px)] w-full !min-h-[min(92vh,56rem)] h-[min(92vh,56rem)] max-h-[96vh]";

/** Square day cell. The right pane is always 23 of these plus the 9rem label (742px). */
const STAY_DAY_CELL_PX = 26;

type CatalogRow = {
  code: string;
  name: string;
  blockCode: string;
  blockName: string;
  blockOrder: number;
  inPackageMenu: boolean;
  dayCap: number;
  price: number | null;
};

type Seat = {
  orderId: string;
  procedureCode: string;
  procedureName?: string;
  ymd: string;
  time: string;
  cabin?: string;
  cabinId?: string;
  staff?: string;
  staffId?: string;
  inPackage: boolean;
  paid: boolean;
  started: boolean;
  blockCode?: string;
  siteIds?: string[];
  note?: string | null;
};

type Miss = {
  procedureCode: string;
  procedureName: string;
  paidOnly: boolean;
  packageContinueAvailable: boolean;
  days: Array<{ ymd: string; reason: string }>;
};

type Ask = { kind: string; procedureCode: string; ymd?: string; qty: number };

type Quota = { code: string; name: string; used: number; limit: number };
type Cabin = { id: string; code: string; name: string };
type Staff = { id: string; fullName: string };

type Plan = {
  version: string;
  stale?: boolean;
  asks: Ask[];
  placed: Array<{ orderId: string; procedureCode: string; ymd: string; inPackage: boolean }>;
  seats: Seat[];
  misses: Miss[];
  keptOld: Array<{ orderId: string; reason: string }>;
  days: Array<{ ymd: string; closed?: boolean; checkout?: boolean }>;
  windows: string[];
  catalog: CatalogRow[];
  todayYmd: string;
  quotas?: Quota[];
  cabins?: Cabin[];
  staff?: Staff[];
  seatingBudgetMs?: number;
};

type BalanceRow = {
  procedureCode: string;
  procedureName: string;
  quotaTotal: number;
  remaining: number;
  isPool?: boolean;
  isQuotaAlias?: boolean;
  needsSkuPicker?: boolean;
  assignable?: boolean;
  bookable?: boolean;
  fulfillment?: string;
  procedureOrder?: number;
  isTransfer?: boolean;
  allowReplace?: boolean;
  transfers?: Array<{ createdAt: string; qty: number; reason: string; fromCode: string }>;
};

type DeptRow = { code: string; name: string; departmentName: string };

type RequestBody = {
  baseVersion?: string;
  lanes?: Array<{ procedureCode: string; autoTarget: number; kind: "package" | "paid" }>;
  cellAdds?: Array<{
    procedureCode: string;
    ymd: string;
    time?: string;
    confirmedPaid?: boolean;
    cabinId?: string;
    staffId?: string | null;
  }>;
  cancels?: Array<{ orderId: string }>;
  moves?: Array<{ orderId: string; toYmd: string; time?: string; cabinId?: string; staffId?: string | null }>;
  seatEdits?: Array<{ orderId: string; cabinId?: string; staffId?: string | null }>;
  unplacedPaidAdds?: Array<{ procedureCode: string; ymd?: string; confirmed?: boolean }>;
  unplacedPackageContinue?: Array<{ procedureCode: string }>;
  answers?: { addAsPaid?: "paid" | "skip"; checkoutMorning?: "place" | "skip"; holes?: "continue" | "fresh" };
  startOn?: string;
  startHm?: string;
  seatOrderIds?: string[];
};

type FormMode = "procedure" | "seat" | "cell";

type FormState = {
  mode: FormMode;
  procedureCode: string;
  procedureName: string;
  ymd: string;
  orderId: string | null;
  time: string;
  cabinId: string;
  staffId: string;
  physio: PhysioChipsValue;
  reason: string;
  confirmedPaid: boolean;
  scope: "this" | "fromDay";
  slots: Array<{ ymd: string; time: string }>;
};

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

function chipsFor(code: string, name: string, seat?: Seat | null): PhysioChipsValue {
  const gate = inferPhysioTypeGate(code, name);
  return {
    ...EMPTY_PHYSIO,
    needsSite: gate.needsSite,
    physioOrderFields: gate.fields,
    allowedSiteCodes: gate.allowedSiteCodes,
    forceSiteTogether: gate.forceSiteTogether,
    hideSitePicker: gate.hideSitePicker,
    sitesHintKey: gate.sitesHintKey,
    siteIds: seat?.siteIds ?? [],
    note: seat?.note ?? null,
  };
}

type CommitPlan = Plan & {
  error?: string;
  code?: string;
  slots?: Array<{ ymd: string; time: string }>;
  seatMisses?: AssignToastMiss[];
  unplaced?: Array<{
    procedureCode: string;
    procedureName: string;
    qty: number;
    days?: AssignToastMiss["days"];
    reason?: string;
  }>;
  seatOrderIds?: string[];
  seatingContinued?: boolean;
  placedLaterWarnings?: unknown;
};

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: CommitPlan }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw = await res.json().catch(() => ({}));
  const data = (raw?.data ?? raw) as CommitPlan;
  return { ok: res.ok, status: res.status, data };
}

export function PackageAssignV3Modal({
  episodeId,
  open,
  onClose,
  onSaved,
}: {
  episodeId: string;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations("patientCard");
  const tc = useTranslations("common");
  const locale = useLocale();
  const physioLabels = useMemo(() => buildPhysioChipsLabels(t), [t]);
  const { auth } = useClinicAuth();
  const permissions = auth?.permissions ?? [];
  const canStorno = permissions.includes(CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_WRITE);
  const canMove = canMoveSeatSlot({
    isPlatformSuperAdmin: auth?.isPlatformSuperAdmin === true,
    canOverride: permissions.includes(CLINIC_PERMISSION.API_CONTRAINDICATION_OVERRIDE),
    isFoManager: permissions.includes(CLINIC_PERMISSION.API_PROCEDURES_FO_MANAGER),
  });
  const [plan, setPlan] = useState<Plan | null>(null);
  const [request, setRequest] = useState<RequestBody>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [deptRows, setDeptRows] = useState<DeptRow[]>([]);
  const [openDepts, setOpenDepts] = useState<Set<string>>(new Set());
  const [stayDays, setStayDays] = useState<string[]>([]);
  const [checkoutYmd, setCheckoutYmd] = useState<string | null>(null);
  const [packagePin, setPackagePin] = useState<string | null>(null);
  const [replaceDraft, setReplaceDraft] = useState<{ from: string; to: string; qty: number; reason: string } | null>(null);
  const [skuPick, setSkuPick] = useState<{ block: string; mode: "one" | "all" } | null>(null);
  const [typeNames, setTypeNames] = useState<Record<string, string>>({});
  const [sites, setSites] = useState<PhysioCatalogSite[]>([]);
  const [programs, setPrograms] = useState<PhysioCatalogListItem[]>([]);
  const [substances, setSubstances] = useState<PhysioCatalogListItem[]>([]);
  const [loadMatrix, setLoadMatrix] = useState<ProcedureLoadMatrix | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [stornoReason, setStornoReason] = useState("");
  const [moveOpen, setMoveOpen] = useState(false);
  const [hoverSeatId, setHoverSeatId] = useState<string | null>(null);
  const [hoverBox, setHoverBox] = useState<{ top: number; left: number } | null>(null);
  const hoverTimer = useRef<number | null>(null);
  const [saveOutcome, setSaveOutcome] = useState<AssignSaveOutcomeState | null>(null);
  const [unseatedLedger, setUnseatedLedger] = useState<AssignToastMiss[]>([]);
  const [seatingContinued, setSeatingContinued] = useState(false);
  const [pendingSeatIds, setPendingSeatIds] = useState<string[]>([]);
  const [seatingBudgetMs, setSeatingBudgetMs] = useState(PACKAGE_ASSIGN_SEATING_BUDGET_MS_DEFAULT);
  const [courseStarted, setCourseStarted] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [startHm, setStartHm] = useState("09:00");
  const [saxlaDayStartHour, setSaxlaDayStartHour] = useState(9);
  const [saxlaDayEndHour, setSaxlaDayEndHour] = useState(18);
  const [saxlaClinicDays, setSaxlaClinicDays] = useState<SaxlaClinicDay[]>([]);

  const v3 = useCallback(
    (path: string) => `/api/sanatorium/episodes/${episodeId}/package-assign/v3/${path}?locale=${encodeURIComponent(locale)}`,
    [episodeId, locale],
  );

  const refreshAssign = useCallback(async () => {
    const assignRes = await fetch(
      `/api/sanatorium/episodes/${episodeId}/package-assign?locale=${encodeURIComponent(locale)}`,
    );
    if (!assignRes.ok) return;
    const body = await assignRes.json().catch(() => ({}));
    const payload = (body?.data ?? body) as {
      balances?: BalanceRow[];
      stayPlan?: { days?: string[]; checkoutYmd?: string | null };
      packageCode?: string;
      packageVersion?: number | string | null;
      courseStarted?: boolean;
      seatingBudgetMs?: number;
      dayStartHour?: number;
      dayEndHour?: number;
      saxlaClinicDays?: SaxlaClinicDay[];
    };
    setBalances(
      Array.isArray(payload?.balances)
        ? payload.balances.map((row) => ({
            procedureCode: row.procedureCode,
            procedureName: row.procedureName,
            quotaTotal: Number(row.quotaTotal) || 0,
            remaining: Number(row.remaining) || 0,
            isPool: Boolean(row.isPool),
            isQuotaAlias: Boolean(row.isQuotaAlias),
            needsSkuPicker: Boolean(row.needsSkuPicker),
            assignable: row.assignable,
            bookable: row.bookable,
            fulfillment: row.fulfillment,
            procedureOrder: row.procedureOrder,
            isTransfer: Boolean(row.isTransfer) || isBathTransferQuota(row.procedureCode),
            allowReplace: Boolean(row.allowReplace),
            transfers: row.transfers,
          }))
        : [],
    );
    const planDays = Array.isArray(payload?.stayPlan?.days)
      ? payload.stayPlan.days.filter((day): day is string => typeof day === "string")
      : [];
    setStayDays(planDays);
    setCheckoutYmd(typeof payload?.stayPlan?.checkoutYmd === "string" ? payload.stayPlan.checkoutYmd : null);
    setPackagePin(
      payload?.packageCode
        ? `${payload.packageCode}${payload.packageVersion != null && payload.packageVersion !== "" ? ` · v${payload.packageVersion}` : ""}`
        : null,
    );
    setCourseStarted(payload.courseStarted === true);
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
      setSaxlaClinicDays(payload.saxlaClinicDays);
    }
  }, [episodeId, locale]);

  const preview = useCallback(
    async (next: RequestBody) => {
      setBusy(true);
      setError(null);
      try {
        const result = await postJson(v3("preview"), next);
        if (!result.ok) {
          setError(result.data.error ?? tc("failed"));
          return;
        }
        setPlan(result.data);
        setRequest({ ...next, baseVersion: result.data.version });
      } finally {
        setBusy(false);
      }
    },
    [tc, v3],
  );

  useEffect(() => {
    if (!open) return;
    setForm(null);
    setUnseatedLedger([]);
    setSaveOutcome(null);
    let cancelled = false;
    void preview({});
    void refreshAssign();
    void (async () => {
      const [typesRes, catRes, loadRes] = await Promise.all([
        fetch(`/api/procedure-types?locale=${encodeURIComponent(locale)}`),
        fetch("/api/physio-catalog"),
        fetch(`/api/sanatorium/procedure-load?locale=${encodeURIComponent(locale)}&bust=${Date.now()}`),
      ]);
      if (cancelled) return;
      if (typesRes.ok) {
        const body = await typesRes.json().catch(() => ({}));
        const rows = (body?.data ?? body?.items ?? body) as Array<{ code?: string; name?: string; departmentName?: string }>;
        if (Array.isArray(rows)) {
          const next: Record<string, string> = {};
          const depts: DeptRow[] = [];
          for (const row of rows) {
            if (!row?.code || !row.name) continue;
            next[row.code] = row.name;
            depts.push({
              code: row.code,
              name: row.name,
              departmentName: typeof row.departmentName === "string" ? row.departmentName : "",
            });
          }
          setTypeNames(next);
          setDeptRows(depts);
        }
      }
      if (catRes.ok) {
        const data = await catRes.json().catch(() => ({}));
        setSites((data.sites ?? data.data?.sites ?? []) as PhysioCatalogSite[]);
        setPrograms((data.programs ?? data.data?.programs ?? []) as PhysioCatalogListItem[]);
        setSubstances((data.substances ?? data.data?.substances ?? []) as PhysioCatalogListItem[]);
      }
      if (loadRes.ok) {
        const body = await loadRes.json().catch(() => ({}));
        const data = body?.data ?? body;
        if (data?.rows && data?.days) setLoadMatrix(data as ProcedureLoadMatrix);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, episodeId, locale, preview, refreshAssign, v3]);

  const days = plan?.days ?? [];
  const catalog = useMemo(
    () =>
      (plan?.catalog ?? []).map((row) => ({
        ...row,
        name: typeNames[row.code] || row.name,
      })),
    [plan, typeNames],
  );

  function countOf(code: string, inPackage: boolean): number {
    return (plan?.seats ?? []).filter(
      (seat) =>
        seat.procedureCode === code &&
        seat.inPackage === inPackage &&
        (Boolean(seat.cabinId) || Boolean(seat.time)),
    ).length;
  }

  function rowOf(code: string): CatalogRow | undefined {
    return catalog.find((row) => row.code === code);
  }

  function displayName(code: string, fallback?: string): string {
    return typeNames[code] || rowOf(code)?.name || fallback || code;
  }

  const procedureNamesByCode = useMemo(() => {
    const map: Record<string, string> = { ...typeNames };
    for (const row of catalog) {
      if (row.code && row.name) map[row.code] = row.name;
    }
    for (const row of balances) {
      if (row.procedureCode && row.procedureName) map[row.procedureCode] = row.procedureName;
    }
    return map;
  }, [typeNames, catalog, balances]);

  function setTarget(code: string, nextCount: number) {
    const lanes = (request.lanes ?? []).filter((lane) => !(lane.procedureCode === code && lane.kind === "package"));
    lanes.push({ procedureCode: code, autoTarget: Math.max(0, nextCount), kind: "package" });
    void preview({ ...request, lanes });
  }

  function setPaidTarget(code: string, nextCount: number) {
    const lanes = (request.lanes ?? []).filter((lane) => !(lane.procedureCode === code && lane.kind === "paid"));
    lanes.push({ procedureCode: code, autoTarget: Math.max(0, nextCount), kind: "paid" });
    void preview({ ...request, lanes });
  }

  function poolMembers(blockCode: string): CatalogRow[] {
    return catalog.filter((row) => row.blockCode === blockCode && row.inPackageMenu && row.code !== blockCode);
  }

  function concreteCode(balance: BalanceRow): string | null {
    if (isBathTransferQuota(balance.procedureCode)) {
      const sku = bathTransferSku(balance.procedureCode);
      return sku || null;
    }
    if (balance.isPool || balance.needsSkuPicker || balance.isQuotaAlias) return null;
    return balance.procedureCode;
  }

  function placePackage(code: string, delta: number) {
    setTarget(code, countOf(code, true) + delta);
  }

  function packageRoom(code: string): number {
    const direct = menuBalances.find((row) => row.procedureCode === code);
    if (direct) return liveRemaining(direct);
    const block = rowOf(code)?.blockCode;
    if (block && block !== code) {
      const pool = menuBalances.find((row) => row.procedureCode === block);
      if (pool) return liveRemaining(pool);
    }
    return 0;
  }

  function liveRemaining(balance: BalanceRow): number {
    const dbUsed = Math.max(0, balance.quotaTotal - balance.remaining);
    const code = concreteCode(balance);
    const seated = code
      ? countOf(code, true)
      : (plan?.seats ?? []).filter((seat) => seat.inPackage && seat.blockCode === balance.procedureCode).length;
    return Math.max(0, balance.remaining - Math.max(0, seated - dbUsed));
  }

  function onBalancePlus(balance: BalanceRow) {
    if (liveRemaining(balance) < 1) return;
    const code = concreteCode(balance);
    if (!code) {
      setSkuPick({ block: balance.procedureCode, mode: "one" });
      return;
    }
    openForm("procedure", code);
  }

  function onBalanceAll(balance: BalanceRow) {
    const rem = liveRemaining(balance);
    if (rem < 1) return;
    const code = concreteCode(balance);
    if (!code) {
      setSkuPick({ block: balance.procedureCode, mode: "all" });
      return;
    }
    placePackage(code, rem);
  }

  async function submitReplace() {
    if (!replaceDraft || busy || !replaceDraft.to || replaceDraft.qty < 1) return;
    const reason = replaceDraft.reason.trim();
    if (reason.length < 7) {
      showApiError({ error: t("replaceBathsReasonHint") });
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sanatorium/episodes/${episodeId}/package-assign/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromCode: replaceDraft.from,
          toCode: replaceDraft.to,
          qty: replaceDraft.qty,
          reason,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError({ error: (data?.error ?? data?.data?.error) as string | undefined }, tc("failed"));
        return;
      }
      const toCode = replaceDraft.to;
      const qty = replaceDraft.qty;
      setReplaceDraft(null);
      await refreshAssign();
      placePackage(toCode, qty);
    } finally {
      setBusy(false);
    }
  }

  async function returnTransfer(quotaCode: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sanatorium/episodes/${episodeId}/package-assign/transfer-return`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quotaCode }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError({ error: (data?.error ?? data?.data?.error) as string | undefined }, tc("failed"));
        return;
      }
      showSuccess(t("replaceReturnOk"));
      await refreshAssign();
      void preview({ ...request });
    } finally {
      setBusy(false);
    }
  }

  function canMinusPaid(code: string): boolean {
    const today = plan?.todayYmd ?? "";
    return (plan?.seats ?? []).some(
      (seat) => seat.procedureCode === code && !seat.inPackage && !seat.paid && !seat.started && seat.ymd >= today,
    );
  }

  function canMinus(code: string): boolean {
    const today = plan?.todayYmd ?? "";
    return (plan?.seats ?? []).some(
      (seat) => seat.procedureCode === code && seat.inPackage && !seat.paid && !seat.started && seat.ymd >= today,
    );
  }

  function needsPaid(code: string, ymd: string): boolean {
    const row = rowOf(code);
    if (!row?.inPackageMenu) return true;
    const used = (plan?.seats ?? []).filter((seat) => seat.inPackage && seat.blockCode === row.blockCode && seat.ymd === ymd).length;
    return used >= row.dayCap;
  }

  function clearSeatHover() {
    if (hoverTimer.current != null) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
    setHoverSeatId(null);
    setHoverBox(null);
  }

  function armSeatHover(orderId: string, target: HTMLElement) {
    if (hoverTimer.current != null) window.clearTimeout(hoverTimer.current);
    const box = target.getBoundingClientRect();
    hoverTimer.current = window.setTimeout(() => {
      hoverTimer.current = null;
      setHoverSeatId(orderId);
      setHoverBox({ top: box.bottom + 4, left: box.left });
    }, SEAT_DOT_HOVER_MS);
  }

  function openForm(mode: FormMode, code: string, ymd = "", orderId: string | null = null) {
    const row = rowOf(code);
    const seat = orderId ? (plan?.seats ?? []).find((item) => item.orderId === orderId) ?? null : null;
    const name = displayName(code, seat?.procedureName);
    setStornoReason("");
    setMoveOpen(false);
    clearSeatHover();
    setForm({
      mode,
      procedureCode: code,
      procedureName: name,
      ymd: seat?.ymd ?? ymd,
      orderId,
      time: seat?.time || plan?.windows[0] || "",
      cabinId: seat?.cabinId || "",
      staffId: seat?.staffId || "",
      physio: chipsFor(code, row?.name || name, seat),
      reason: "",
      confirmedPaid: false,
      scope: "this",
      slots: [],
    });
    if (orderId) {
      void postJson(v3("reschedule-options"), { orderId }).then((result) => {
        if (!result.ok) return;
        setForm((current) =>
          current && current.orderId === orderId ? { ...current, slots: result.data.slots ?? [] } : current,
        );
      });
    }
  }

  async function applyForm() {
    if (!form || !plan) return;
    if (!form.orderId && !form.ymd) {
      setError(t("packageAssignV3AddSession"));
      return;
    }
    const paidDay = !form.orderId && form.ymd ? needsPaid(form.procedureCode, form.ymd) : false;
    if (paidDay && !form.confirmedPaid) {
      setError(t("packageAssignV3ConfirmPaidDay"));
      return;
    }
    const next: RequestBody = { ...request };
    const seat = form.orderId ? plan.seats.find((item) => item.orderId === form.orderId) : undefined;
    if (form.orderId && seat) {
      if (seat && (form.ymd !== seat.ymd || form.time !== seat.time)) {
        const legal = form.slots.some((slot) => slot.ymd === form.ymd && slot.time === form.time);
        if (!legal) {
          setError(t("packageAssignNoLegalSlot"));
          return;
        }
        next.moves = [
          ...(request.moves ?? []),
          {
            orderId: form.orderId,
            toYmd: form.ymd,
            time: form.time,
            ...(form.cabinId ? { cabinId: form.cabinId } : {}),
            ...(form.staffId ? { staffId: form.staffId } : {}),
          },
        ];
      } else if (form.cabinId !== (seat.cabinId ?? "") || form.staffId !== (seat.staffId ?? "")) {
        next.seatEdits = [
          ...(request.seatEdits ?? []),
          {
            orderId: form.orderId,
            ...(form.cabinId ? { cabinId: form.cabinId } : {}),
            ...(form.staffId ? { staffId: form.staffId } : {}),
          },
        ];
      }
    }
    if (!form.orderId && form.ymd) {
      next.cellAdds = [
        ...(request.cellAdds ?? []),
        {
          procedureCode: form.procedureCode,
          ymd: form.ymd,
          ...(form.time ? { time: form.time } : {}),
          ...(paidDay ? { confirmedPaid: true } : {}),
          ...(form.cabinId ? { cabinId: form.cabinId } : {}),
          ...(form.staffId ? { staffId: form.staffId } : {}),
        },
      ];
    }
    const zoneChanged = Boolean(
      form.orderId &&
        ((form.physio.note ?? "") !== (seat?.note ?? "") ||
          JSON.stringify(form.physio.siteIds ?? []) !== JSON.stringify(seat?.siteIds ?? [])),
    );
    if (form.orderId && zoneChanged) {
      if (form.reason.trim().length < 7) {
        setError(t("packageAssignReason"));
        return;
      }
      setBusy(true);
      try {
        const saved = await postJson(v3("session-params"), {
          orderId: form.orderId,
          scope: form.scope,
          reason: form.reason.trim(),
          regime: {
            siteIds: form.physio.siteIds,
            siteApplyMode: form.physio.siteApplyMode,
            siteLaterality: form.physio.siteLaterality,
            physioFields: form.physio.physioFields,
            note: form.physio.note,
          },
        });
        if (!saved.ok) {
          showApiError(saved.data, tc("failed"));
          return;
        }
      } finally {
        setBusy(false);
      }
    }
    setForm(null);
    await preview(next);
  }

  function needsExplicitStart(start?: { date: string; hm: string }): boolean {
    if (start || courseStarted) return false;
    const hasWork =
      (request.lanes?.some((lane) => lane.autoTarget > 0) ?? false) ||
      (request.cellAdds?.length ?? 0) > 0;
    const liveSeats = (plan?.seats ?? []).filter((seat) => !seat.started).length;
    return hasWork && liveSeats === 0;
  }

  function publishSeatOutcome(
    requested: AssignToastLine[],
    seatMisses: AssignToastMiss[],
    unplaced: Array<{ procedureCode: string; procedureName: string; qty: number; days?: AssignToastMiss["days"]; reason?: string }>,
    touchedProcedureKeys: Iterable<string>,
  ) {
    const misses: AssignToastMiss[] = [...seatMisses];
    for (const row of unplaced) {
      misses.push({
        procedureCode: row.procedureCode,
        procedureName: row.procedureName,
        qty: row.qty,
        reason: row.reason,
        days: row.days,
      });
    }
    setUnseatedLedger((prev) => mergeUnseatedLedgerMisses(prev, misses, touchedProcedureKeys));
    if (misses.length > 0) {
      setSaveOutcome({ requested, misses });
      const placedLines = buildPackageAssignPlacedLines(requested, misses, (key, values) =>
        t(key, values),
      );
      if (placedLines.length > 0) {
        showSuccess(placedLines.slice(0, 8).join("\n"));
      }
      return;
    }
    setSaveOutcome(null);
  }

  function collectTouchedProcedureKeys(requested: AssignToastLine[]): Set<string> {
    const keys = new Set<string>();
    for (const lane of request.lanes ?? []) {
      if (lane.autoTarget > 0 && lane.procedureCode) keys.add(lane.procedureCode);
    }
    for (const add of request.cellAdds ?? []) {
      if (add.procedureCode) keys.add(add.procedureCode);
    }
    for (const row of requested) {
      if (row.procedureCode) keys.add(row.procedureCode);
    }
    return keys;
  }

  async function runSave(start?: { date: string; hm: string }) {
    if (!plan) return;
    setBusy(true);
    setSeatingContinued(false);
    try {
      const result = await postJson(v3("commit"), {
        ...request,
        baseVersion: plan.version,
        ...(pendingSeatIds.length > 0 ? { seatOrderIds: pendingSeatIds } : {}),
        ...(start ? { startOn: start.date, startHm: start.hm } : {}),
      });
      if (result.status === 409) {
        setError(t("packageAssignStale"));
        await preview({});
        return;
      }
      if (!result.ok) {
        setError(result.data.error ?? tc("failed"));
        return;
      }
      const planMisses = Array.isArray(result.data?.misses) ? result.data.misses : [];
      const seatMisses = (Array.isArray(result.data?.seatMisses) ? result.data.seatMisses : []) as AssignToastMiss[];
      const unplaced = Array.isArray(result.data?.unplaced) ? result.data.unplaced : [];
      const nextSeatIds = Array.isArray(result.data?.seatOrderIds)
        ? result.data.seatOrderIds.filter((id): id is string => typeof id === "string")
        : [];
      setPendingSeatIds(nextSeatIds);
      setSeatingContinued(result.data?.seatingContinued === true);
      const requested: AssignToastLine[] = (plan?.placed ?? [])
        .filter((row) => row.orderId.startsWith("new:"))
        .map((row) => ({
          procedureCode: row.procedureCode,
          procedureName:
            plan?.catalog.find((c) => c.code === row.procedureCode)?.name ?? row.procedureCode,
          qty: 1,
        }));
      const touched = collectTouchedProcedureKeys(requested);
      for (const miss of [...seatMisses, ...unplaced]) {
        const key = miss.procedureCode || ("procedureName" in miss ? miss.procedureName : undefined);
        if (key) touched.add(key);
      }
      publishSeatOutcome(requested, seatMisses, unplaced, touched);
      const placedLaterToast = placedLaterWarningToastText(result.data?.placedLaterWarnings, (key, values) =>
        t(key, values),
      );
      if (placedLaterToast) showWarning(placedLaterToast);
      await preview(request);
      await refreshAssign();
      onSaved();
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!plan) return;
    if (needsExplicitStart()) {
      const { ymd, hour, minute } = defaultSaxlaDialogStart({
        now: new Date(),
        dayStartHour: saxlaDayStartHour,
        dayEndHour: saxlaDayEndHour,
        days: saxlaClinicDays.length > 0 ? saxlaClinicDays : undefined,
      });
      setStartDate(ymd);
      setStartHm(formatSaxlaHm({ hour, minute }));
      setStartOpen(true);
      return;
    }
    await runSave();
  }

  async function storno(orderId: string) {
    if (stornoReason.trim().length < 7) {
      setError(t("packageAssignReason"));
      return;
    }
    setBusy(true);
    try {
      const result = await postJson(v3("storno"), { orderId, reason: stornoReason.trim() });
      if (!result.ok) {
        showApiError(result.data, tc("failed"));
        return;
      }
      setForm(null);
      setStornoReason("");
      await preview({});
    } finally {
      setBusy(false);
    }
  }

  function reasonLabel(reason: string): string {
    switch (reason) {
      case "bath_rest":
        return t("packageAssignMissBathRest");
      case "series_rhythm":
        return t("packageAssignMissSeriesRhythm");
      case "day_full":
        return t("packageAssignMissDayFull");
      case "same_day":
        return t("packageAssignMissSameDay");
      case "closed":
        return t("packageAssignMissClosed");
      case "checkout_closed":
        return t("packageAssignMissCheckoutNoon");
      case "paid_locked":
        return t("packageAssignPaidLocked");
      case "time_not_offered":
        return t("packageAssignTimeNotOffered");
      case "contraindicated":
        return t("packageAssignContraindicated");
      default:
        return t("packageAssignMissNoSlot");
    }
  }

  function answer(patch: NonNullable<RequestBody["answers"]>) {
    void preview({ ...request, answers: { ...request.answers, ...patch } });
  }

  const columnDays = useMemo(() => {
    if (stayDays.length > 0) return stayWindowDays({ days: stayDays, checkoutYmd });
    return (plan?.days ?? []).map((day) => day.ymd);
  }, [stayDays, checkoutYmd, plan?.days]);

  const menuBalances = useMemo(
    () =>
      balances
        .filter((row) => row.assignable !== false && !row.isTransfer && !isBathTransferQuota(row.procedureCode))
        .sort(
          (a, b) =>
            (a.procedureOrder ?? 0) - (b.procedureOrder ?? 0) || a.procedureName.localeCompare(b.procedureName),
        ),
    [balances],
  );

  const unpaidDue = unpaidAmountDue(plan?.seats ?? [], (code) => rowOf(code)?.price ?? null);

  function siteTitle(siteId: string): string {
    const site = sites.find((item) => item.id === siteId);
    if (!site) return "";
    if (locale.startsWith("ru")) return site.titleRu || site.titleAz;
    if (locale.startsWith("en")) return site.titleEn || site.titleAz;
    return site.titleAz;
  }

  function cardNote(code: string): string | null {
    const seat = (plan?.seats ?? []).find(
      (item) => item.procedureCode === code && (item.note || (item.siteIds?.length ?? 0) > 0),
    );
    if (!seat) return null;
    const zone = (seat.siteIds ?? []).map((id) => siteTitle(id)).filter(Boolean).join(", ");
    const text = [zone, seat.note].filter(Boolean).join(" · ");
    return text || null;
  }

  function toneOf(ymd: string): "closed" | "past" | "open" {
    const meta = (plan?.days ?? []).find((day) => day.ymd === ymd);
    const inStay = stayDays.length === 0 || stayDays.includes(ymd);
    return dayColumnTone({
      ymd,
      todayYmd: plan?.todayYmd ?? "",
      checkoutYmd,
      closed: Boolean(meta?.closed) || !inStay,
      sunday: isBakuSundayYmd(ymd),
    });
  }

  const assignedCodes = useMemo(() => {
    const codes = new Set<string>();
    for (const seat of plan?.seats ?? []) codes.add(seat.procedureCode);
    for (const lane of request.lanes ?? []) if (lane.autoTarget > 0) codes.add(lane.procedureCode);
    return [...codes];
  }, [plan, request.lanes]);

  const gridRows = useMemo(() => {
    const seats = plan?.seats ?? [];
    const rows = assignedCodes.map((code) => {
      const mine = seats.filter((seat) => seat.procedureCode === code);
      const inPackage = mine.some((seat) => seat.inPackage);
      const stamped =
        mine.find((seat) => seat.inPackage && seat.blockCode)?.blockCode ||
        catalog.find((row) => row.code === code)?.blockCode ||
        code;
      return {
        key: code,
        procedureCode: code,
        inPackage,
        packageQuotaCode: inPackage ? stamped : null,
      };
    });
    const firstAt = new Map<string, number>();
    seats.forEach((seat, index) => {
      if (!firstAt.has(seat.procedureCode)) firstAt.set(seat.procedureCode, index);
    });
    return sortStayPlanRows(
      rows,
      menuBalances.map((row) => ({ code: row.procedureCode, order: row.procedureOrder ?? 0 })),
      firstAt,
    );
  }, [assignedCodes, catalog, menuBalances, plan?.seats]);

  const monthSpans = useMemo(() => stayMonthSpans(columnDays), [columnDays]);
  const loadRows = useMemo(() => {
    const taken = new Set(assignedCodes);
    return (loadMatrix?.rows ?? []).filter(
      (row) => !taken.has(row.procedureCode) && (row.total > 0 || row.cells.some((cell) => cell.count > 0)),
    );
  }, [assignedCodes, loadMatrix]);

  const seatInForm = form?.orderId ? (plan?.seats ?? []).find((seat) => seat.orderId === form.orderId) : null;
  const timeChoices = form?.orderId
    ? form.slots.filter((slot) => !form.ymd || slot.ymd === form.ymd).map((slot) => slot.time)
    : plan?.windows ?? [];

  const formPanel = form ? (
    <div className="absolute inset-0 z-20 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3">
      <h4 className="m-0 mb-2 font-medium">{form.procedureName}</h4>
      <div className="mb-2 grid gap-2 sm:grid-cols-2">
        {!form.orderId ? (
          <label className="text-xs">
            {t("packageAssignV3Day")}
            <select
              className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
              value={form.ymd}
              onChange={(event) => setForm({ ...form, ymd: event.target.value })}
            >
              <option value="">{tc("select")}</option>
              {days.filter((day) => !day.closed && day.ymd >= (plan?.todayYmd ?? "")).map((day) => (
                <option key={day.ymd} value={day.ymd}>
                  {day.ymd}
                  {day.checkout ? ` · ${t("packageAssignV3Checkout")}` : ""}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="text-xs">
            {t("packageAssignV3Day")}
            <select
              className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
              value={form.ymd}
              onChange={(event) => {
                const ymd = event.target.value;
                const slot = form.slots.find((item) => item.ymd === ymd);
                setForm({ ...form, ymd, time: slot?.time ?? form.time });
              }}
            >
              {[...new Set(form.slots.map((slot) => slot.ymd))].map((ymd) => (
                <option key={ymd} value={ymd}>
                  {ymd}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-xs">
          {t("packageAssignV3Time")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
            value={form.time}
            onChange={(event) => setForm({ ...form, time: event.target.value })}
          >
            {timeChoices.length === 0 ? <option value="">{t("packageAssignNoLegalSlot")}</option> : null}
            {timeChoices.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t("packageAssignV3Cabin")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
            value={form.cabinId}
            onChange={(event) => setForm({ ...form, cabinId: event.target.value })}
          >
            <option value="">{tc("select")}</option>
            {(plan?.cabins ?? []).map((cabin) => (
              <option key={cabin.id} value={cabin.id}>
                {cabin.name || cabin.code}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          {t("packageAssignV3Staff")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
            value={form.staffId}
            onChange={(event) => setForm({ ...form, staffId: event.target.value })}
          >
            <option value="">{tc("select")}</option>
            {(plan?.staff ?? []).map((person) => (
              <option key={person.id} value={person.id}>
                {person.fullName}
              </option>
            ))}
          </select>
        </label>
      </div>
      {form.ymd && !form.orderId && needsPaid(form.procedureCode, form.ymd) ? (
        <label className="mb-2 flex items-center gap-2 text-[0.8125rem] text-[#E74C3C]">
          <input
            type="checkbox"
            checked={form.confirmedPaid}
            onChange={(event) => setForm({ ...form, confirmedPaid: event.target.checked })}
          />
          {t("packageAssignV3ConfirmPaidDay")}
        </label>
      ) : null}
      <PhysioSiteChips
        value={form.physio}
        catalog={sites}
        programs={programs}
        substances={substances}
        locale={locale}
        editable
        compact
        labels={physioLabels}
        onSitesChange={(siteIds) => setForm((current) => (current ? { ...current, physio: { ...current.physio, siteIds } } : current))}
        onModeChange={(siteApplyMode) =>
          setForm((current) => (current ? { ...current, physio: { ...current.physio, siteApplyMode } } : current))
        }
        onNoteBlur={(note) => setForm((current) => (current ? { ...current, physio: { ...current.physio, note } } : current))}
        onLateralityChange={(siteId, laterality) =>
          setForm((current) =>
            current
              ? { ...current, physio: { ...current.physio, siteLaterality: { ...current.physio.siteLaterality, [siteId]: laterality } } }
              : current,
          )
        }
        onFieldsChange={(physioFields) =>
          setForm((current) => (current ? { ...current, physio: { ...current.physio, physioFields } } : current))
        }
      />
      {form.orderId ? (
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="text-xs">
            {t("packageAssignReason")}
            <input
              className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
              value={form.reason}
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
            />
          </label>
          <label className="text-xs">
            {t("packageAssignV3ScopeThis")}
            <select
              className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
              value={form.scope}
              onChange={(event) => setForm({ ...form, scope: event.target.value === "fromDay" ? "fromDay" : "this" })}
            >
              <option value="this">{t("packageAssignV3ScopeThis")}</option>
              <option value="fromDay">{t("packageAssignV3ScopeFromDay")}</option>
            </select>
          </label>
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        {form.orderId && seatInForm && !seatInForm.paid && !seatInForm.started ? (
          <button
            type="button"
            className={`${DANGER_BUTTON_CLASS} h-9 min-h-9 text-[0.8125rem]`}
            onClick={() => {
              const orderId = form.orderId;
              setForm(null);
              if (orderId) void preview({ ...request, cancels: [...(request.cancels ?? []), { orderId }] });
            }}
          >
            {tc("delete")}
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <button type="button" className={MODAL_FOOTER_OUTLINE_CLASS} onClick={() => setForm(null)}>
            {tc("cancel")}
          </button>
          <button type="button" className={MODAL_FOOTER_PRIMARY_CLASS} disabled={busy} onClick={() => void applyForm()}>
            {form.orderId ? t("packageAssignV3ApplyParams") : t("packageAssignV3AddSession")}
          </button>
        </div>
      </div>
      {seatInForm?.paid && canStorno ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
          <input
            className={`${MODAL_INPUT_CLASS} min-w-48`}
            value={stornoReason}
            onChange={(event) => setStornoReason(event.target.value)}
            placeholder={t("packageAssignReason")}
          />
          <button type="button" className={`${DANGER_BUTTON_CLASS} h-9 min-h-9 text-[0.8125rem]`} onClick={() => void storno(seatInForm.orderId)}>
            {t("packageAssignStorno")}
          </button>
        </div>
      ) : null}
    </div>
  ) : null;

  const seatReadOnly = seatInForm
    ? seatDetailReadOnly(seatFact({ ymd: seatInForm.ymd, todayYmd: plan?.todayYmd ?? "", started: seatInForm.started }))
    : false;
  const seatStatusLabel = (fact: ReturnType<typeof seatFact>) => {
    if (fact === "done") return t("packageAssignV3SeatDone");
    if (fact === "started") return t("packageAssignV3SeatStarted");
    if (fact === "missed") return t("packageAssignV3SeatMissed");
    return t("packageAssignV3SeatPlanned");
  };
  const siteLabel = (siteId: string) => {
    const site = sites.find((item) => item.id === siteId);
    if (!site) return siteId;
    if (locale.startsWith("ru")) return site.titleRu || site.titleAz || site.code;
    if (locale.startsWith("en")) return site.titleEn || site.titleAz || site.code;
    return site.titleAz || site.code;
  };
  const hoverSeat = hoverSeatId ? (plan?.seats ?? []).find((seat) => seat.orderId === hoverSeatId) ?? null : null;

  const seatDialog =
    form && form.mode === "seat" && seatInForm ? (
      <ModalShell
        open
        title={form.procedureName}
        titleId="package-assign-v3-seat-title"
        onClose={() => setForm(null)}
        closeLabel={tc("close")}
        maxWidthClass="max-w-[440px]"
        overlayZClass="z-[240]"
        bodyClassName="mt-3 min-h-0 overflow-y-auto"
        footer={
          seatReadOnly ? (
            <div className="mt-4 flex justify-end">
              <button type="button" className={MODAL_FOOTER_OUTLINE_CLASS} onClick={() => setForm(null)}>
                {tc("close")}
              </button>
            </div>
          ) : (
            <div className="mt-4 flex items-center justify-between gap-2">
              {!seatInForm.paid && !seatInForm.started ? (
                <button
                  type="button"
                  className={`${DANGER_BUTTON_CLASS} h-9 min-h-9 text-[0.8125rem]`}
                  onClick={() => {
                    const orderId = form.orderId;
                    setForm(null);
                    if (orderId) void preview({ ...request, cancels: [...(request.cancels ?? []), { orderId }] });
                  }}
                >
                  {tc("delete")}
                </button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <button type="button" className={MODAL_FOOTER_OUTLINE_CLASS} onClick={() => setForm(null)}>
                  {tc("cancel")}
                </button>
                <button type="button" className={MODAL_FOOTER_PRIMARY_CLASS} disabled={busy} onClick={() => void applyForm()}>
                  {t("packageAssignV3ApplyParams")}
                </button>
              </div>
            </div>
          )
        }
      >
        <p className="m-0 text-xs text-[#1E293B]">
          {seatStatusLabel(seatFact({ ymd: seatInForm.ymd, todayYmd: plan?.todayYmd ?? "", started: seatInForm.started }))}
          {" · "}
          {seatInForm.inPackage
            ? t("fromPackage")
            : `${t("extraLine")}${rowOf(seatInForm.procedureCode)?.price != null ? ` · ${Number(rowOf(seatInForm.procedureCode)?.price).toFixed(2)} AZN` : ""}`}
        </p>
        <p className="m-0 mt-1 text-xs text-[#1E293B]">
          {seatInForm.ymd} · {seatInForm.time || "—"} · {seatInForm.cabin || "—"} · {seatInForm.staff || "—"}
        </p>
        {(seatInForm.siteIds ?? []).length > 0 ? (
          <p className="m-0 mt-1 text-xs">{(seatInForm.siteIds ?? []).map(siteLabel).join(", ")}</p>
        ) : null}
        {seatInForm.note ? <p className="m-0 mt-1 text-xs">{seatInForm.note}</p> : null}
        {seatReadOnly ? null : (
          <>
            <div className="mt-2">
              <PhysioSiteChips
                value={form.physio}
                catalog={sites}
                programs={programs}
                substances={substances}
                locale={locale}
                editable
                compact
                labels={physioLabels}
                onSitesChange={(siteIds) => setForm((current) => (current ? { ...current, physio: { ...current.physio, siteIds } } : current))}
                onModeChange={(siteApplyMode) =>
                  setForm((current) => (current ? { ...current, physio: { ...current.physio, siteApplyMode } } : current))
                }
                onNoteBlur={(note) => setForm((current) => (current ? { ...current, physio: { ...current.physio, note } } : current))}
                onLateralityChange={(siteId, laterality) =>
                  setForm((current) =>
                    current
                      ? { ...current, physio: { ...current.physio, siteLaterality: { ...current.physio.siteLaterality, [siteId]: laterality } } }
                      : current,
                  )
                }
                onFieldsChange={(physioFields) =>
                  setForm((current) => (current ? { ...current, physio: { ...current.physio, physioFields } } : current))
                }
              />
            </div>
            <div className="mt-2 grid gap-2">
              <label className="text-xs">
                {t("packageAssignV3ScopeThis")}
                <select
                  className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                  value={form.scope}
                  onChange={(event) => setForm({ ...form, scope: event.target.value === "fromDay" ? "fromDay" : "this" })}
                >
                  <option value="this">{t("packageAssignV3ScopeThis")}</option>
                  <option value="fromDay">{t("packageAssignV3ScopeFromDay")}</option>
                </select>
              </label>
              <label className="text-xs">
                {t("packageAssignReason")}
                <input
                  className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                  value={form.reason}
                  onChange={(event) => setForm({ ...form, reason: event.target.value })}
                />
              </label>
            </div>
            {canMove ? (
              <div className="mt-2 border-t border-slate-200 pt-2">
                <button type="button" className={MODAL_FOOTER_OUTLINE_CLASS} onClick={() => setMoveOpen((open) => !open)}>
                  {t("packageAssignV3MoveSlot")}
                </button>
                {moveOpen ? (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <label className="text-xs">
                      {t("packageAssignV3Day")}
                      <select
                        className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                        value={form.ymd}
                        onChange={(event) => {
                          const ymd = event.target.value;
                          const slot = form.slots.find((item) => item.ymd === ymd);
                          setForm({ ...form, ymd, time: slot?.time ?? form.time });
                        }}
                      >
                        {[...new Set(form.slots.map((slot) => slot.ymd))].map((ymd) => (
                          <option key={ymd} value={ymd}>
                            {ymd}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs">
                      {t("packageAssignV3Time")}
                      <select
                        className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                        value={form.time}
                        onChange={(event) => setForm({ ...form, time: event.target.value })}
                      >
                        {timeChoices.length === 0 ? <option value="">{t("packageAssignNoLegalSlot")}</option> : null}
                        {timeChoices.map((time) => (
                          <option key={time} value={time}>
                            {time}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs">
                      {t("packageAssignV3Cabin")}
                      <select
                        className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                        value={form.cabinId}
                        onChange={(event) => setForm({ ...form, cabinId: event.target.value })}
                      >
                        <option value="">{tc("select")}</option>
                        {(plan?.cabins ?? []).map((cabin) => (
                          <option key={cabin.id} value={cabin.id}>
                            {cabin.name || cabin.code}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs">
                      {t("packageAssignV3Staff")}
                      <select
                        className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                        value={form.staffId}
                        onChange={(event) => setForm({ ...form, staffId: event.target.value })}
                      >
                        <option value="">{tc("select")}</option>
                        {(plan?.staff ?? []).map((person) => (
                          <option key={person.id} value={person.id}>
                            {person.fullName}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        )}
        {seatInForm.paid && canStorno ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
            <input
              className={`${MODAL_INPUT_CLASS} min-w-48 flex-1`}
              value={stornoReason}
              onChange={(event) => setStornoReason(event.target.value)}
              placeholder={t("packageAssignReason")}
            />
            <button type="button" className={`${DANGER_BUTTON_CLASS} h-9 min-h-9 text-[0.8125rem]`} onClick={() => void storno(seatInForm.orderId)}>
              {t("packageAssignStorno")}
            </button>
          </div>
        ) : null}
      </ModalShell>
    ) : null;

  return (
    <ModalShell
      open={open}
      title={t("packageAssignV3Title")}
      onClose={onClose}
      closeLabel={tc("cancel")}
      maxWidthClass={`${MODAL_FULL_FILL_CLASS} overflow-hidden flex flex-col`}
      bodyClassName="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden"
      footer={
        <ModalFooter
          onCancel={onClose}
          onSubmit={() => void save()}
          busy={busy}
          submitLabel={t("packageAssignSave")}
          cancelLabel={tc("cancel")}
        />
      }
    >
      <div className="relative flex min-h-0 flex-1 flex-col">
      <PackageAssignSeatingOverlay
        open={busy}
        budgetMs={seatingBudgetMs}
        seatingContinued={seatingContinued}
        t={(key, values) => t(key, values)}
      />
      {error ? <p role="alert" className={`mb-2 text-[0.8125rem] ${TEXT_DANGER_CLASS}`}>{error}</p> : null}
      {!plan ? <p className={`mb-2 text-[0.8125rem] ${TEXT_MUTED_CLASS}`}>{t("packageAssignV3Loading")}</p> : null}
      {(plan?.asks ?? []).map((ask) => (
        <div key={`${ask.kind}-${ask.procedureCode}-${ask.ymd ?? ""}`} className="mb-2 rounded border border-amber-300 bg-amber-50 p-2 text-[0.8125rem]">
          <p className="m-0 font-medium">{displayName(ask.procedureCode)}</p>
          {ask.kind === "checkoutMorning" ? <p className="m-0">{t("packageAssignCheckoutAskBody")}</p> : null}
          {ask.kind === "addAsPaid" ? <p className="m-0">{t("packageAssignAddAsPaidAsk")}</p> : null}
          {ask.kind === "holes" ? <p className="m-0">{t("packageAssignHolesAskBody")}</p> : null}
          <div className="mt-2 flex flex-wrap gap-2">
            {ask.kind === "checkoutMorning" ? (
              <>
                <button type="button" className={MODAL_FOOTER_PRIMARY_CLASS} onClick={() => answer({ checkoutMorning: "place" })}>
                  {t("packageAssignCheckoutAskYes")}
                </button>
                <button type="button" className={MODAL_FOOTER_OUTLINE_CLASS} onClick={() => answer({ checkoutMorning: "skip" })}>
                  {t("packageAssignCheckoutAskNo")}
                </button>
              </>
            ) : null}
            {ask.kind === "addAsPaid" ? (
              <>
                <button type="button" className={MODAL_FOOTER_PRIMARY_CLASS} onClick={() => answer({ addAsPaid: "paid" })}>
                  {t("packageAssignAddPaidOnAllDays")}
                </button>
                <button type="button" className={MODAL_FOOTER_OUTLINE_CLASS} onClick={() => answer({ addAsPaid: "skip" })}>
                  {tc("cancel")}
                </button>
              </>
            ) : null}
            {ask.kind === "holes" ? (
              <>
                <button type="button" className={MODAL_FOOTER_OUTLINE_CLASS} onClick={() => answer({ holes: "continue" })}>
                  {t("packageAssignHolesContinue")}
                </button>
                <button type="button" className={MODAL_FOOTER_OUTLINE_CLASS} onClick={() => answer({ holes: "fresh" })}>
                  {t("packageAssignHolesFresh")}
                </button>
              </>
            ) : null}
          </div>
        </div>
      ))}
      <div className="grid h-full min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_calc(9rem+598px)]">
        <div className="grid min-h-0 grid-cols-1 gap-3 overflow-hidden md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="min-h-0 space-y-3 overflow-y-auto pr-1">
            <h4 className="text-sm font-medium">{t("packageBalanceTitle")}</h4>
            {packagePin ? <p className={`m-0 text-xs ${TEXT_MUTED_CLASS}`}>{t("packageAssignPinnedVersion", { pin: packagePin })}</p> : null}
            <ul className="space-y-1">
              {menuBalances.map((balance) => {
                const childTransfers = balances.filter((row) => {
                  if (!row.isTransfer && !isBathTransferQuota(row.procedureCode)) return false;
                  return parseTransferQuota(row.procedureCode)?.fromCode === balance.procedureCode;
                });
                const rem = liveRemaining(balance);
                const envelope = bathTransferEnvelope({
                  sourceQuotaTotal: balance.quotaTotal,
                  sourceRemaining: rem,
                  childQuotaTotals: childTransfers.map((row) => row.quotaTotal),
                });
                const poolHint = balance.isPool || balance.needsSkuPicker || balance.isQuotaAlias;
                const members = poolMembers(balance.procedureCode);
                return (
                  <li key={balance.procedureCode} className="border-b border-slate-100 px-1 py-1.5 text-[0.8125rem]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-medium leading-tight">{balance.procedureName}</div>
                        <p className={`text-[0.6875rem] leading-tight ${TEXT_MUTED_CLASS}`}>
                          {t("remaining")}: {rem} / {balance.quotaTotal}
                          {envelope.childTotal > 0 ? ` · ${t("replaceEnvelopeHint", { used: envelope.used, max: envelope.max })}` : ""}
                          {poolHint ? ` · ${t("packageAssignPoolHint")}` : ""}
                        </p>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        {balance.allowReplace ? (
                          <button
                            type="button"
                            className={`${SECONDARY_BUTTON_CLASS} !px-2 !py-0.5 text-xs`}
                            disabled={busy || rem < 1}
                            onClick={() =>
                              setReplaceDraft({
                                from: balance.procedureCode,
                                to: "",
                                qty: 1,
                                reason: "",
                              })
                            }
                          >
                            {t("replaceBaths")}
                          </button>
                        ) : null}
                        {balance.fulfillment === "LAB_ORDER" ? null : (
                          <button
                            type="button"
                            className={`${SECONDARY_BUTTON_CLASS} !px-2 !py-0.5 text-xs`}
                            disabled={busy || rem < 1}
                            onClick={() => onBalanceAll(balance)}
                          >
                            {tc("all")}
                          </button>
                        )}
                        <button
                          type="button"
                          className={`${PRIMARY_BUTTON_CLASS} !px-2 !py-0.5 text-xs`}
                          disabled={busy || rem < 1}
                          aria-label={tc("add")}
                          onClick={() => onBalancePlus(balance)}
                        >
                          +
                        </button>
                      </div>
                    </div>
                    {skuPick?.block === balance.procedureCode ? (
                      <ul className="mt-1 space-y-1">
                        {members.map((member) => (
                          <li key={member.code}>
                            <button
                              type="button"
                              className="text-left text-xs text-[#1F4E79]"
                              disabled={busy}
                              onClick={() => {
                                const qty = skuPick.mode === "all" ? rem : 1;
                                setSkuPick(null);
                                if (skuPick.mode === "all") {
                                  placePackage(member.code, qty);
                                  return;
                                }
                                openForm("procedure", member.code);
                              }}
                            >
                              {member.name}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {replaceDraft?.from === balance.procedureCode ? (
                      <div className="mt-2 grid gap-1">
                        <label className="text-xs">
                          {t("replaceBathsTo")}
                          <select
                            className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                            value={replaceDraft.to}
                            onChange={(event) => setReplaceDraft({ ...replaceDraft, to: event.target.value })}
                          >
                            <option value="">{tc("select")}</option>
                            {catalog
                              .filter((row) => row.inPackageMenu && row.code !== balance.procedureCode)
                              .map((row) => (
                                <option key={row.code} value={row.code}>
                                  {row.name}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label className="text-xs">
                          {t("replaceBathsQty")}
                          <input
                            type="number"
                            min={1}
                            max={rem}
                            className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                            value={replaceDraft.qty}
                            onChange={(event) =>
                              setReplaceDraft({
                                ...replaceDraft,
                                qty: Math.max(1, Math.min(rem, Number(event.target.value) || 1)),
                              })
                            }
                          />
                        </label>
                        <label className="text-xs">
                          {t("packageAssignReason")}
                          <input
                            className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
                            value={replaceDraft.reason}
                            onChange={(event) => setReplaceDraft({ ...replaceDraft, reason: event.target.value })}
                          />
                        </label>
                        <div className="flex justify-end gap-2">
                          <button type="button" className={MODAL_FOOTER_OUTLINE_CLASS} onClick={() => setReplaceDraft(null)}>
                            {tc("cancel")}
                          </button>
                          <button type="button" className={MODAL_FOOTER_PRIMARY_CLASS} disabled={busy} onClick={() => void submitReplace()}>
                            {tc("save")}
                          </button>
                        </div>
                      </div>
                    ) : null}
                    {childTransfers.length > 0 ? (
                      <ul className="mt-1 space-y-1 border-l-2 border-amber-200 pl-2">
                        {childTransfers.map((xfer) => {
                          const xRem = liveRemaining(xfer);
                          return (
                          <li key={xfer.procedureCode} className="flex items-center justify-between gap-2 py-1 text-xs">
                            <div className="min-w-0">
                              <div className="truncate font-medium leading-tight">{xfer.procedureName || bathTransferSku(xfer.procedureCode)}</div>
                              <p className={`text-[0.6875rem] leading-tight ${TEXT_MUTED_CLASS}`}>
                                {t("remaining")}: {xRem} / {xfer.quotaTotal}
                              </p>
                            </div>
                            <div className="flex shrink-0 gap-1">
                              <button
                                type="button"
                                className={`${SECONDARY_BUTTON_CLASS} !px-2 !py-0.5 text-[0.6875rem]`}
                                disabled={busy || xRem < 1}
                                title={t("replaceReturnUnused")}
                                onClick={() => void returnTransfer(xfer.procedureCode)}
                              >
                                {t("replaceReturn")}
                              </button>
                              <button
                                type="button"
                                className={`${SECONDARY_BUTTON_CLASS} !px-2 !py-0.5 text-[0.6875rem]`}
                                disabled={busy || xRem < 1}
                                onClick={() => onBalanceAll(xfer)}
                              >
                                {tc("all")}
                              </button>
                              <button
                                type="button"
                                className={`${PRIMARY_BUTTON_CLASS} !px-2 !py-0.5 text-[0.6875rem]`}
                                disabled={busy || xRem < 1}
                                aria-label={tc("add")}
                                onClick={() => onBalancePlus(xfer)}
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
            <div className="pt-3">
              <h4 className="mb-2 text-sm font-medium">{t("extraProceduresTitle")}</h4>
              <div className="mb-2">
                <CatalogField
                  kind="FREE_TEXT"
                  label={t("catalogSearch")}
                  value={query}
                  onChange={(value) => {
                    const next = String(value ?? "");
                    setQuery(next);
                    if (!next.trim()) setOpenDepts(new Set());
                  }}
                  options={[]}
                  widthPreset="select"
                />
              </div>
              {(() => {
                const q = query.trim().toLocaleLowerCase(locale);
                const groups = extraDepartmentGroups(deptRows, t("departmentOther"))
                  .map((group) => {
                    const visible =
                      !q || group.department.toLocaleLowerCase(locale).includes(q)
                        ? group.rows
                        : group.rows.filter(
                            (item) =>
                              item.name.toLocaleLowerCase(locale).includes(q) ||
                              item.code.toLocaleLowerCase(locale).includes(q),
                          );
                    return { department: group.department, rows: visible };
                  })
                  .filter((group) => group.rows.length > 0);
                if (q && groups.length === 0) return <p className={TEXT_MUTED_CLASS}>{t("catalogSearchEmpty")}</p>;
                return groups.map((group) => {
                  const deptOpen = q.length > 0 || openDepts.has(group.department);
                  return (
                    <div key={group.department} className="mb-2">
                      <button
                        type="button"
                        className="flex w-full items-center justify-between gap-2 py-1 text-left text-xs font-semibold text-[#1F4E79]"
                        onClick={() =>
                          setOpenDepts((prev) => {
                            const next = new Set(prev);
                            if (next.has(group.department)) next.delete(group.department);
                            else next.add(group.department);
                            return next;
                          })
                        }
                      >
                        <span>{group.department}</span>
                        <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${deptOpen ? "rotate-180" : ""}`} aria-hidden />
                      </button>
                      {deptOpen ? (
                        <ul className="space-y-1">
                          {group.rows.map((item) => (
                            <li key={item.code} className="flex items-center justify-between gap-2 border-b border-slate-100 px-1 py-1.5 text-[0.8125rem]">
                              <span className="min-w-0 truncate font-medium">{item.name}</span>
                              <button
                                type="button"
                                className={`${PRIMARY_BUTTON_CLASS} !px-2 !py-0.5 text-xs`}
                                disabled={busy}
                                aria-label={tc("add")}
                                onClick={() => openForm("cell", item.code)}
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
          <div className="relative flex min-h-0 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            <h4 className="text-sm font-medium">{t("assignedReceiptTitle")}</h4>
            <ul className="space-y-1">
              {assignedCodes.map((code) => {
                const packageSeats = countOf(code, true);
                const extraSeats = (plan?.seats ?? []).filter((seat) => seat.procedureCode === code && !seat.inPackage).length;
                const state = assignCardState({ packageSeats, extraSeats });
                if (!state) return null;
                const total = packageSeats + extraSeats;
                const minusKind = assignMinusKind({
                  state,
                  canMinusPaid: canMinusPaid(code),
                  canMinusPackage: canMinus(code),
                });
                const plusKind = assignPlusKind({ state, packageRoom: packageRoom(code) });
                const border =
                  state === "paid" ? "!border-[#E74C3C]" : state === "package" ? "!border-[#2E86C1]" : "!border-[#D5D8DC]";
                const priceLine = extraPriceLine({ unitPrice: rowOf(code)?.price ?? null, count: extraSeats });
                const openCard = () =>
                  openForm(
                    "procedure",
                    code,
                    "",
                    (plan?.seats ?? []).find((seat) => seat.procedureCode === code && !seat.started)?.orderId ?? null,
                  );
                return (
                  <li key={code} className={`${CARD_CONTAINER_CLASS} px-2 pb-1 text-[0.8125rem] ${border}`}>
                    <div className="flex h-12 items-center gap-2">
                      <button type="button" className="min-w-0 flex-1 truncate text-left font-medium" onClick={openCard}>
                        {displayName(code)}
                      </button>
                      <div className="flex shrink-0 items-center gap-1 text-slate-600">
                        <button
                          type="button"
                          className={TABLE_ROW_ICON_BTN_CLASS}
                          aria-label={minusKind === "paid" ? t("extraLine") : t("packageAssignByPackage")}
                          disabled={busy || minusKind == null}
                          onClick={() =>
                            minusKind === "paid"
                              ? setPaidTarget(code, extraSeats - 1)
                              : setTarget(code, packageSeats - 1)
                          }
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="min-w-4 text-center tabular-nums">{total}</span>
                        <button
                          type="button"
                          className={TABLE_ROW_ICON_BTN_CLASS}
                          aria-label={plusKind === "paid" ? t("extraLine") : t("packageAssignByPackage")}
                          disabled={busy}
                          onClick={() =>
                            plusKind === "paid"
                              ? setPaidTarget(code, extraSeats + 1)
                              : setTarget(code, packageSeats + 1)
                          }
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    {state !== "paid" ? (
                      <div className="flex h-5 items-center justify-between gap-2 text-[0.6875rem] leading-none text-[#1F4E79]">
                        <span className="min-w-0 truncate">{t("fromPackage")}</span>
                        <span className="rounded-full bg-[#1F4E79] px-1.5 py-0.5 text-white tabular-nums">{packageSeats}</span>
                      </div>
                    ) : null}
                    {state !== "package" ? (
                      <div className="flex h-5 items-center justify-between gap-2 text-[0.6875rem] leading-none text-[#C0392B]">
                        <span className="min-w-0 truncate">
                          {t("extraLine")}
                          {priceLine ? ` · ${priceLine}` : ""}
                        </span>
                        <span className="rounded-full bg-[#C0392B] px-1.5 py-0.5 text-white tabular-nums">{extraSeats}</span>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {(plan?.misses ?? []).length > 0 ? <h4 className="text-sm font-medium">{t("packageAssignV3Unplaced")}</h4> : null}
            {(plan?.misses ?? []).map((miss) => (
              <div key={miss.procedureCode} className="rounded border border-[#E5E7EB] p-2">
                <p className="m-0 font-medium">{miss.procedureName}</p>
                {miss.days.map((day) => (
                  <div key={day.ymd} className="mt-1 flex flex-wrap items-center gap-2">
                    <span>
                      {day.ymd}: {reasonLabel(day.reason)}
                    </span>
                    {day.reason === "day_full" ? <span className={TEXT_MUTED_CLASS}>{t("packageAssignPaidOnlyConsequence")}</span> : null}
                    <button
                      type="button"
                      className={MODAL_FOOTER_PRIMARY_CLASS}
                      onClick={() =>
                        void preview({
                          ...request,
                          unplacedPaidAdds: [...(request.unplacedPaidAdds ?? []), { procedureCode: miss.procedureCode, ymd: day.ymd, confirmed: true }],
                        })
                      }
                    >
                      {t("packageAssignAddPaidOnThisDay")}
                    </button>
                  </div>
                ))}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={MODAL_FOOTER_PRIMARY_CLASS}
                    onClick={() =>
                      void preview({
                        ...request,
                        unplacedPaidAdds: [...(request.unplacedPaidAdds ?? []), { procedureCode: miss.procedureCode, confirmed: true }],
                      })
                    }
                  >
                    {t("packageAssignAddPaidOnAllDays")}
                  </button>
                  <button
                    type="button"
                    className={MODAL_FOOTER_OUTLINE_CLASS}
                    disabled={!miss.packageContinueAvailable}
                    title={miss.packageContinueAvailable ? undefined : t("packageAssignContinueFreeDisabled")}
                    onClick={() =>
                      void preview({
                        ...request,
                        unplacedPackageContinue: [...(request.unplacedPackageContinue ?? []), { procedureCode: miss.procedureCode }],
                      })
                    }
                  >
                    {t("packageAssignContinueFree")}
                  </button>
                </div>
              </div>
            ))}
            {form && form.mode === "procedure" ? formPanel : null}
          </div>
            <p className="shrink-0 border-t border-[#D5DADF] bg-white pt-2 text-right text-[0.8125rem] font-semibold tabular-nums">
              {t("amountDue")}: {unpaidDue.toFixed(2)} AZN
            </p>
          </div>
        </div>
        <div className="relative flex min-h-0 min-w-0 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-auto">
            <div style={{ width: `calc(9rem + ${columnDays.length} * ${STAY_DAY_CELL_PX}px)` }}>
            <table className="w-full table-fixed border-separate border-spacing-0 text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 w-36 bg-white px-1 py-1 text-left" />
                  {monthSpans.map((group) => (
                    <th key={group.ymd.slice(0, 7)} colSpan={group.span} className="px-0.5 py-0.5 text-center text-xs font-semibold text-[#2C3E50]">
                      {stayMonthTitle(group.ymd, locale)}
                    </th>
                  ))}
                </tr>
                <tr>
                  <th className="sticky left-0 z-10 w-36 bg-white px-1 py-1 text-left" />
                  {columnDays.map((ymd) => (
                    <th key={ymd} className={`h-[26px] w-[26px] px-0 text-center text-[0.8125rem] font-semibold leading-none tabular-nums ${toneOf(ymd) === "open" ? "text-[#2C3E50]" : TEXT_MUTED_CLASS}`}>
                      {ymd.slice(8)}
                    </th>
                  ))}
                </tr>
                <tr>
                  <th className="sticky left-0 z-10 w-36 bg-white px-1 py-0 text-left" />
                  {columnDays.map((ymd) => (
                    <th key={`wd-${ymd}`} className={`h-[26px] w-[26px] px-0 text-center text-[0.625rem] font-medium leading-none ${TEXT_MUTED_CLASS}`}>
                      {stayWeekdayShort(ymd, locale)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {gridRows.map((row, index) => {
                  const code = row.procedureCode;
                  const note = cardNote(code);
                  const blockStart = stayPlanRowStartsBlock(row, index > 0 ? gridRows[index - 1]! : null);
                  const blockLine = blockStart ? "border-t border-dashed border-slate-300" : "";
                  return (
                    <tr key={code}>
                      <th title={note || displayName(code)} className={`sticky left-0 z-10 h-[26px] w-36 max-w-36 overflow-hidden bg-white px-1 text-left font-medium ${blockLine}`}>
                        <div className="truncate">{displayName(code)}</div>
                      </th>
                      {columnDays.map((ymd) => {
                        const tone = toneOf(ymd);
                        const seats = (plan?.seats ?? []).filter((seat) => seat.procedureCode === code && seat.ymd === ymd);
                        const future = tone === "open";
                        const bg = tone === "closed" ? "bg-slate-100" : tone === "past" ? "bg-rose-50" : "";
                        const checkoutMark = checkoutYmd === ymd ? "shadow-[inset_2px_0_0_0_#1F4E79]" : "";
                        return (
                          <td key={ymd} className={`h-[26px] w-[26px] px-0 text-center align-middle ${bg} ${checkoutMark} ${blockLine}`}>
                            {seats.map((seat) => (
                              <button
                                key={seat.orderId}
                                type="button"
                                aria-label={seat.time}
                                onMouseEnter={(event) => armSeatHover(seat.orderId, event.currentTarget)}
                                onMouseLeave={clearSeatHover}
                                onClick={() => {
                                  clearSeatHover();
                                  openForm("seat", code, ymd, seat.orderId);
                                }}
                                className={`mx-0.5 inline-block h-2.5 w-2.5 rounded-full ${stayPlanDotClass({ done: seat.started, paid: seat.paid, inPackage: seat.inPackage })}`}
                              />
                            ))}
                            {seats.length === 0 && future ? (
                              <button type="button" className="h-4 w-4" aria-label={displayName(code)} onClick={() => openForm("cell", code, ymd)} />
                            ) : null}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                {loadRows.map((row) => (
                  <tr key={`load-${row.procedureCode}`}>
                    <th className="sticky left-0 z-10 h-[26px] w-36 max-w-36 truncate bg-white px-1 text-left font-normal">{row.procedureName}</th>
                    {columnDays.map((ymd) => {
                      const tone = toneOf(ymd);
                      const cell = row.cells.find((item) => item.ymd === ymd);
                      const pctLabel = cell && cell.pct != null ? `${Math.round(cell.pct * 100)}%` : "";
                      const label = cell && cell.count > 0 ? pctLabel : "";
                      const bg = tone === "closed" ? "bg-slate-100" : tone === "past" ? "bg-rose-50" : "";
                      const checkoutMark = checkoutYmd === ymd ? "shadow-[inset_2px_0_0_0_#1F4E79]" : "";
                      return (
                        <td
                          key={ymd}
                          className={`h-[26px] w-[26px] px-0 text-center text-[0.625rem] leading-none tabular-nums text-[#1A1A1A] ${bg} ${checkoutMark}`}
                          style={cell && cell.count > 0 ? { backgroundColor: procedureLoadLevelColor(cell.level) } : undefined}
                          title={cell && cell.capacity != null ? `${cell.count}/${cell.capacity}` : undefined}
                        >
                          {label}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            {loadMatrix && loadRows.length === 0 ? <p className={`mt-2 ${TEXT_MUTED_CLASS}`}>{t("procedureLoadAllAssigned")}</p> : null}
            {!loadMatrix ? <p className={`mt-2 ${TEXT_MUTED_CLASS}`}>{t("procedureLoadEmpty")}</p> : null}
          </div>
          <div className="mt-2 flex shrink-0 flex-col gap-1.5 text-xs text-[#1E293B]">
            <div className={`flex items-center gap-2 text-[0.6875rem] tabular-nums ${TEXT_MUTED_CLASS}`}>
              <span>{t("procedureLoadLow")}</span>
              <div className="flex h-2 flex-1 overflow-hidden rounded">
                {Array.from({ length: 10 }, (_, index) => (
                  <div key={index} className="flex-1" style={{ background: procedureLoadLevelColor(index) }} />
                ))}
              </div>
              <span>{t("procedureLoadHigh")}</span>
            </div>
            <p className="m-0 flex flex-wrap gap-3">
              <span className="inline-flex items-center gap-1">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${STAY_PLAN_MONEY_DOT_CLASS.package}`} />
                {t("stayPlanPackage")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${STAY_PLAN_MONEY_DOT_CLASS.unpaidExtra}`} />
                {t("stayPlanUnpaidExtra")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${STAY_PLAN_MONEY_DOT_CLASS.paid}`} />
                {t("stayPlanPaid")}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${STAY_PLAN_MONEY_DOT_CLASS.package} ${STAY_PLAN_DONE_RING_CLASS}`} />
                {t("stayPlanDone")}
              </span>
            </p>
          </div>
          {form && form.mode === "cell" ? formPanel : null}
        </div>
      </div>
      <PackageAssignUnseatedLedger
        misses={unseatedLedger}
        title={t("packageAssignUnplacedTitle")}
        procedureNamesByCode={procedureNamesByCode}
        t={(key, values) => t(key, values)}
      />
      {hoverSeat && hoverBox ? (
        <div
          className="pointer-events-none fixed z-40 max-w-56 rounded border border-slate-200 bg-white px-2 py-1 text-[0.6875rem] leading-snug text-[#1E293B] shadow"
          style={{ top: hoverBox.top, left: hoverBox.left }}
        >
          <p className="m-0 font-medium">{displayName(hoverSeat.procedureCode, hoverSeat.procedureName)}</p>
          <p className="m-0">
            {seatStatusLabel(seatFact({ ymd: hoverSeat.ymd, todayYmd: plan?.todayYmd ?? "", started: hoverSeat.started }))}
          </p>
          <p className="m-0">
            {hoverSeat.inPackage
              ? t("fromPackage")
              : `${t("extraLine")}${rowOf(hoverSeat.procedureCode)?.price != null ? ` · ${Number(rowOf(hoverSeat.procedureCode)?.price).toFixed(2)} AZN` : ""}`}
          </p>
          <p className="m-0">
            {hoverSeat.ymd} · {hoverSeat.time || "—"}
          </p>
          {hoverSeat.cabin ? <p className="m-0">{hoverSeat.cabin}</p> : null}
          {hoverSeat.staff ? <p className="m-0">{hoverSeat.staff}</p> : null}
          {(hoverSeat.siteIds ?? []).length > 0 ? <p className="m-0">{(hoverSeat.siteIds ?? []).map(siteLabel).join(", ")}</p> : null}
          {hoverSeat.note ? <p className="m-0">{hoverSeat.note}</p> : null}
        </div>
      ) : null}
      {saveOutcome && saveOutcome.misses.length > 0 ? (
        <AssignSaveOutcomePanel
          outcome={saveOutcome}
          onShowLoad={() => setSaveOutcome(null)}
          onReseat={() => void runSave()}
          t={(key, values) => t(key, values)}
        />
      ) : null}
      </div>
      {seatDialog}
      <ModalShell
        open={startOpen}
        title={t("packageAssignStartTitle")}
        onClose={() => setStartOpen(false)}
        overlayZClass="z-[500]"
        maxWidthClass="max-w-md"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => setStartOpen(false)}>
              {tc("cancel")}
            </button>
            <button
              type="button"
              className={PRIMARY_BUTTON_CLASS}
              disabled={busy || !startDate || !startHm}
              onClick={() => {
                setStartOpen(false);
                void runSave({ date: startDate, hm: startHm });
              }}
            >
              {t("packageAssignSave")}
            </button>
          </div>
        }
      >
        <p className={`mb-3 text-sm ${TEXT_MUTED_CLASS}`}>{t("packageAssignStartHint")}</p>
        <div className="flex flex-wrap items-end gap-3">
          <DatePicker
            label={t("packageAssignStartDate")}
            value={startDate}
            onChange={(iso) => {
              const today = todayBakuYmd();
              const yesterday = addBakuDays(today, -1);
              if (iso && iso < yesterday) {
                showApiError({ error: t("packageAssignErrStartBeforeYesterday") });
                return;
              }
              if (iso && iso < today && courseStarted) {
                showApiError({ error: t("packageAssignErrStartNotEmpty") });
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
              label={t("packageAssignStartHour")}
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
    </ModalShell>
  );
}
