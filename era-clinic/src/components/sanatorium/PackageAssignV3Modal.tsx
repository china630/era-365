"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  MODAL_INPUT_CLASS,
  ModalFooter,
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TABLE_ROW_ICON_BTN_CLASS,
  TEXT_DANGER_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { useClinicAuth } from "@/hooks/useClinicAuth";
import { ProcedureLoadMatrixView } from "@/components/sanatorium/ProcedureLoadMatrixView";
import type { ProcedureLoadMatrix } from "@/domain/planning/procedure-load-matrix";
import {
  PhysioSiteChips,
  type PhysioCatalogListItem,
  type PhysioCatalogSite,
  type PhysioChipsValue,
} from "@/components/physio/PhysioSiteChips";
import { buildPhysioChipsLabels } from "@/components/physio/physio-chips-labels";
import { inferPhysioTypeGate } from "@/domain/physio/physio-type-gate";
import { stayWeekdayShort } from "@/domain/sanatorium/stay-day-axis";

const MODAL_FULL_FILL_CLASS =
  "max-w-[min(99vw,1680px)] w-full !min-h-[min(92vh,56rem)] h-[min(92vh,56rem)] max-h-[96vh]";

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
  placed: Array<{ procedureCode: string; ymd: string; inPackage: boolean }>;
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
};

type BalanceRow = {
  procedureCode: string;
  procedureName: string;
  quotaTotal: number;
  remaining: number;
};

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

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: Plan & { error?: string; code?: string; slots?: Array<{ ymd: string; time: string }> } }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw = await res.json().catch(() => ({}));
  const data = (raw?.data ?? raw) as Plan & { error?: string; code?: string; slots?: Array<{ ymd: string; time: string }> };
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
  const canStorno = Boolean(auth?.permissions?.includes(CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_WRITE));
  const [plan, setPlan] = useState<Plan | null>(null);
  const [request, setRequest] = useState<RequestBody>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [typeNames, setTypeNames] = useState<Record<string, string>>({});
  const [sites, setSites] = useState<PhysioCatalogSite[]>([]);
  const [programs, setPrograms] = useState<PhysioCatalogListItem[]>([]);
  const [substances, setSubstances] = useState<PhysioCatalogListItem[]>([]);
  const [loadMatrix, setLoadMatrix] = useState<ProcedureLoadMatrix | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [stornoReason, setStornoReason] = useState("");

  const v3 = useCallback(
    (path: string) => `/api/sanatorium/episodes/${episodeId}/package-assign/v3/${path}?locale=${encodeURIComponent(locale)}`,
    [episodeId, locale],
  );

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
    let cancelled = false;
    void preview({});
    void (async () => {
      const [assignRes, typesRes, catRes, loadRes] = await Promise.all([
        fetch(`/api/sanatorium/episodes/${episodeId}/package-assign?locale=${encodeURIComponent(locale)}`),
        fetch(`/api/procedure-types?locale=${encodeURIComponent(locale)}`),
        fetch("/api/physio-catalog"),
        fetch(`/api/sanatorium/procedure-load?locale=${encodeURIComponent(locale)}&bust=${Date.now()}`),
      ]);
      if (cancelled) return;
      if (assignRes.ok) {
        const body = await assignRes.json().catch(() => ({}));
        const payload = body?.data ?? body;
        setBalances(
          Array.isArray(payload?.balances)
            ? payload.balances.map((row: BalanceRow) => ({
                procedureCode: row.procedureCode,
                procedureName: row.procedureName,
                quotaTotal: row.quotaTotal,
                remaining: row.remaining,
              }))
            : [],
        );
      }
      if (typesRes.ok) {
        const body = await typesRes.json().catch(() => ({}));
        const rows = (body?.data ?? body?.items ?? body) as Array<{ code?: string; name?: string }>;
        if (Array.isArray(rows)) {
          const next: Record<string, string> = {};
          for (const row of rows) {
            if (row?.code && row.name) next[row.code] = row.name;
          }
          setTypeNames(next);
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
  }, [open, episodeId, locale, preview, v3]);

  const days = plan?.days ?? [];
  const catalog = useMemo(
    () =>
      (plan?.catalog ?? []).map((row) => ({
        ...row,
        name: typeNames[row.code] || row.name,
      })),
    [plan, typeNames],
  );

  const blocks = useMemo(() => {
    const groups = new Map<string, { code: string; name: string; order: number; rows: CatalogRow[] }>();
    for (const row of catalog) {
      const current = groups.get(row.blockCode) ?? { code: row.blockCode, name: row.blockName, order: row.blockOrder, rows: [] };
      current.rows.push({ ...row, name: typeNames[row.code] || row.name });
      groups.set(row.blockCode, current);
    }
    return [...groups.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  }, [catalog, typeNames]);

  const needle = query.trim().toLowerCase();
  const matches = useCallback(
    (name: string, code: string) => !needle || name.toLowerCase().includes(needle) || code.toLowerCase().includes(needle),
    [needle],
  );

  function countOf(code: string, inPackage: boolean): number {
    return (plan?.seats ?? []).filter((seat) => seat.procedureCode === code && seat.inPackage === inPackage).length;
  }

  function rowOf(code: string): CatalogRow | undefined {
    return catalog.find((row) => row.code === code);
  }

  function displayName(code: string, fallback?: string): string {
    return typeNames[code] || rowOf(code)?.name || fallback || code;
  }

  function quotaLabel(blockCode: string): string | null {
    const fromPlan = (plan?.quotas ?? []).find((row) => row.code === blockCode);
    if (fromPlan && fromPlan.limit > 0) return t("packageAssignV3Quota", { used: fromPlan.used, limit: fromPlan.limit });
    const balance = balances.find((row) => row.procedureCode === blockCode);
    if (!balance || balance.quotaTotal <= 0) return null;
    const used = Math.max(0, balance.quotaTotal - balance.remaining);
    return t("packageAssignV3Quota", { used, limit: balance.quotaTotal });
  }

  function setTarget(code: string, nextCount: number) {
    const lanes = (request.lanes ?? []).filter((lane) => !(lane.procedureCode === code && lane.kind === "package"));
    lanes.push({ procedureCode: code, autoTarget: Math.max(0, nextCount), kind: "package" });
    void preview({ ...request, lanes });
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

  function openForm(mode: FormMode, code: string, ymd = "", orderId: string | null = null) {
    const row = rowOf(code);
    const seat = orderId ? (plan?.seats ?? []).find((item) => item.orderId === orderId) ?? null : null;
    const name = displayName(code, seat?.procedureName);
    setStornoReason("");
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

  async function save() {
    if (!plan) return;
    setBusy(true);
    try {
      const result = await postJson(v3("commit"), { ...request, baseVersion: plan.version });
      if (result.status === 409) {
        setError(t("packageAssignStale"));
        await preview({});
        return;
      }
      if (!result.ok) {
        setError(result.data.error ?? tc("failed"));
        return;
      }
      onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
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

  const assignedCodes = useMemo(() => {
    const codes = new Set<string>();
    for (const seat of plan?.seats ?? []) codes.add(seat.procedureCode);
    for (const lane of request.lanes ?? []) if (lane.autoTarget > 0) codes.add(lane.procedureCode);
    return [...codes];
  }, [plan, request.lanes]);

  const paidRows = catalog.filter((row) => countOf(row.code, false) > 0);
  const inPackageBlocks = blocks
    .map((block) => ({ ...block, rows: block.rows.filter((row) => row.inPackageMenu && matches(row.name, row.code)) }))
    .filter((block) => block.rows.length > 0);
  const outside = catalog.filter((row) => !row.inPackageMenu && matches(row.name, row.code));
  const seatInForm = form?.orderId ? (plan?.seats ?? []).find((seat) => seat.orderId === form.orderId) : null;
  const timeChoices = form?.orderId
    ? form.slots.filter((slot) => !form.ymd || slot.ymd === form.ymd).map((slot) => slot.time)
    : plan?.windows ?? [];

  const formPanel = form ? (
    <div className="absolute inset-0 z-20 overflow-y-auto rounded-lg border border-slate-200 bg-white p-3">
      <h4 className="m-0 mb-2 font-medium">{form.procedureName}</h4>
      <div className="mb-2 grid gap-2 sm:grid-cols-2">
        {!form.orderId ? (
          <label className="text-[12px]">
            {t("packageAssignV3Board")}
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
          <label className="text-[12px]">
            {t("packageAssignV3Board")}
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
        <label className="text-[12px]">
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
        <label className="text-[12px]">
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
        <label className="text-[12px]">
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
        <label className="mb-2 flex items-center gap-2 text-[13px] text-[#E74C3C]">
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
          <label className="text-[12px]">
            {t("packageAssignReason")}
            <input
              className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
              value={form.reason}
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
            />
          </label>
          <label className="text-[12px]">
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
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {form.orderId && seatInForm && !seatInForm.paid && !seatInForm.started ? (
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() => {
              const orderId = form.orderId;
              setForm(null);
              if (orderId) void preview({ ...request, cancels: [...(request.cancels ?? []), { orderId }] });
            }}
          >
            {tc("delete")}
          </button>
        ) : null}
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => setForm(null)}>
          {tc("cancel")}
        </button>
        <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy} onClick={() => void applyForm()}>
          {form.orderId ? t("packageAssignV3ApplyParams") : t("packageAssignV3AddSession")}
        </button>
      </div>
      {seatInForm?.paid && canStorno ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
          <input
            className={`${MODAL_INPUT_CLASS} min-w-48`}
            value={stornoReason}
            onChange={(event) => setStornoReason(event.target.value)}
            placeholder={t("packageAssignReason")}
          />
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void storno(seatInForm.orderId)}>
            {t("packageAssignStorno")}
          </button>
        </div>
      ) : null}
    </div>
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
      {error ? <p role="alert" className={`mb-2 text-[13px] ${TEXT_DANGER_CLASS}`}>{error}</p> : null}
      {!plan ? <p className={`mb-2 text-[13px] ${TEXT_MUTED_CLASS}`}>{t("packageAssignV3Loading")}</p> : null}
      {(plan?.asks ?? []).map((ask) => (
        <div key={`${ask.kind}-${ask.procedureCode}-${ask.ymd ?? ""}`} className="mb-2 rounded border border-amber-300 bg-amber-50 p-2 text-[13px]">
          <p className="m-0 font-medium">{displayName(ask.procedureCode)}</p>
          {ask.kind === "checkoutMorning" ? <p className="m-0">{t("packageAssignCheckoutAskBody")}</p> : null}
          {ask.kind === "addAsPaid" ? <p className="m-0">{t("packageAssignAddAsPaidAsk")}</p> : null}
          {ask.kind === "holes" ? <p className="m-0">{t("packageAssignHolesAskBody")}</p> : null}
          <div className="mt-2 flex flex-wrap gap-2">
            {ask.kind === "checkoutMorning" ? (
              <>
                <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => answer({ checkoutMorning: "place" })}>
                  {t("packageAssignCheckoutAskYes")}
                </button>
                <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => answer({ checkoutMorning: "skip" })}>
                  {t("packageAssignCheckoutAskNo")}
                </button>
              </>
            ) : null}
            {ask.kind === "addAsPaid" ? (
              <>
                <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => answer({ addAsPaid: "paid" })}>
                  {t("packageAssignAddPaidOnAllDays")}
                </button>
                <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => answer({ addAsPaid: "skip" })}>
                  {tc("cancel")}
                </button>
              </>
            ) : null}
            {ask.kind === "holes" ? (
              <>
                <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => answer({ holes: "continue" })}>
                  {t("packageAssignHolesContinue")}
                </button>
                <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => answer({ holes: "fresh" })}>
                  {t("packageAssignHolesFresh")}
                </button>
              </>
            ) : null}
          </div>
        </div>
      ))}
      <div className="grid h-full min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="grid min-h-0 grid-cols-1 gap-3 overflow-hidden md:grid-cols-2">
          <div className="min-h-0 space-y-3 overflow-y-auto pr-1">
            <h4 className="text-sm font-medium">{t("packageAssignV3Source")}</h4>
            <input
              className={`${MODAL_INPUT_CLASS} w-full`}
              value={query}
              placeholder={tc("search")}
              aria-label={tc("search")}
              onChange={(event) => setQuery(event.target.value)}
            />
            {inPackageBlocks.map((block) => (
              <div key={block.code}>
                <p className="m-0 text-[13px] font-semibold">
                  {block.name}
                  {quotaLabel(block.code) ? <span className={`ml-2 font-normal ${TEXT_MUTED_CLASS}`}>{quotaLabel(block.code)}</span> : null}
                </p>
                <ul className="mt-1 space-y-1">
                  {block.rows.map((row) => (
                    <li key={row.code} className="flex items-center justify-between gap-2 border-b border-slate-100 py-1 text-[13px]">
                      <span className="min-w-0 truncate">{row.name}</span>
                      <button
                        type="button"
                        className={`${PRIMARY_BUTTON_CLASS} !px-2 !py-0.5 text-[12px]`}
                        disabled={busy}
                        aria-label={tc("add")}
                        onClick={() => setTarget(row.code, countOf(row.code, true) + 1)}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div>
              <h4 className="text-sm font-medium">{t("packageAssignV3OutOfPackage")}</h4>
              <ul className="mt-1 space-y-1">
                {outside.map((row) => (
                  <li key={row.code} className="flex items-center justify-between gap-2 border-b border-slate-100 py-1 text-[13px]">
                    <span className="min-w-0 truncate">{row.name}</span>
                    <button
                      type="button"
                      className={`${SECONDARY_BUTTON_CLASS} !px-2 !py-0.5 text-[12px]`}
                      disabled={busy}
                      aria-label={tc("add")}
                      onClick={() => openForm("cell", row.code)}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="relative min-h-0 space-y-3 overflow-y-auto pr-1">
            <h4 className="text-sm font-medium">{t("packageAssignV3Assigned")}</h4>
            {blocks.map((block) => {
              const rows = block.rows.filter((row) => assignedCodes.includes(row.code) && row.inPackageMenu);
              if (rows.length === 0) return null;
              return (
                <div key={block.code}>
                  <p className="m-0 text-[13px] font-semibold">
                    {block.name}
                    {quotaLabel(block.code) ? <span className={`ml-2 font-normal ${TEXT_MUTED_CLASS}`}>{quotaLabel(block.code)}</span> : null}
                  </p>
                  <ul className="mt-1 space-y-1">
                    {rows.map((row) => {
                      const qty = countOf(row.code, true);
                      return (
                        <li key={row.code} className={`${CARD_CONTAINER_CLASS} flex items-center justify-between gap-2 px-2 py-1.5 text-[13px]`}>
                          <button type="button" className="min-w-0 truncate text-left font-medium" onClick={() => openForm("procedure", row.code, "", (plan?.seats ?? []).find((seat) => seat.procedureCode === row.code && !seat.started)?.orderId ?? null)}>
                            {row.name}
                          </button>
                          <div className="flex shrink-0 items-center gap-1 text-[#2980B9]">
                            <button
                              type="button"
                              className={TABLE_ROW_ICON_BTN_CLASS}
                              aria-label={t("packageAssignByPackage")}
                              disabled={busy || !canMinus(row.code)}
                              onClick={() => setTarget(row.code, qty - 1)}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-4 text-center tabular-nums">{qty}</span>
                            <button
                              type="button"
                              className={TABLE_ROW_ICON_BTN_CLASS}
                              aria-label={t("packageAssignByPackage")}
                              disabled={busy}
                              onClick={() => setTarget(row.code, qty + 1)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            {paidRows.length > 0 ? (
              <div>
                <p className="m-0 font-semibold text-[#E74C3C]">{t("packageAssignPaidOverLimit")}</p>
                <p className={`m-0 text-[12px] ${TEXT_MUTED_CLASS}`}>{t("packageAssignFromPackageBlock")}</p>
                {paidRows.map((row) => (
                  <button
                    key={row.code}
                    type="button"
                    className="mt-1 block text-left text-[13px] text-[#E74C3C]"
                    onClick={() => openForm("procedure", row.code, "", (plan?.seats ?? []).find((seat) => seat.procedureCode === row.code && !seat.inPackage && !seat.started)?.orderId ?? null)}
                  >
                    {row.name} {t("packageAssignPaidCount", { count: countOf(row.code, false) })}
                  </button>
                ))}
              </div>
            ) : null}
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
                      className={SECONDARY_BUTTON_CLASS}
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
                    className={SECONDARY_BUTTON_CLASS}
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
                    className={SECONDARY_BUTTON_CLASS}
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
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col">
          <h4 className="mb-1 text-sm font-medium">{t("packageAssignV3Board")}</h4>
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr>
                  <th className="sticky left-0 bg-white p-1 text-left" />
                  {days.map((day) => (
                    <th key={day.ymd} className={`p-1 text-center font-semibold tabular-nums ${day.closed ? TEXT_MUTED_CLASS : "text-[#2C3E50]"}`}>
                      {day.ymd.slice(8)}
                      {day.checkout ? <span className="block text-[10px] font-medium">{t("packageAssignV3Checkout")}</span> : null}
                      {day.closed ? <span className="block text-[10px] font-medium">{t("packageAssignV3Weekend")}</span> : null}
                    </th>
                  ))}
                </tr>
                <tr>
                  <th className="sticky left-0 bg-white" />
                  {days.map((day) => (
                    <th key={`wd-${day.ymd}`} className={`pb-1 text-center text-[10px] font-medium ${TEXT_MUTED_CLASS}`}>
                      {stayWeekdayShort(day.ymd, locale)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {assignedCodes.map((code) => (
                  <tr key={code}>
                    <th className="sticky left-0 max-w-36 truncate bg-white px-1 py-1 text-left font-medium">{displayName(code)}</th>
                    {days.map((day) => {
                      const seats = (plan?.seats ?? []).filter((seat) => seat.procedureCode === code && seat.ymd === day.ymd);
                      const future = day.ymd >= (plan?.todayYmd ?? "");
                      return (
                        <td key={day.ymd} className={`p-1 text-center ${day.closed ? "bg-slate-100" : ""}`}>
                          {seats.map((seat) => (
                            <button
                              key={seat.orderId}
                              type="button"
                              aria-label={seat.time}
                              disabled={!future || seat.started}
                              onClick={() => openForm("seat", code, day.ymd, seat.orderId)}
                              className="mx-0.5 inline-block h-3 w-3 rounded-full"
                              style={{
                                background: seat.started ? "transparent" : seat.inPackage ? "#2980B9" : "#E74C3C",
                                border: seat.started ? "1px solid #7F8C8D" : "none",
                              }}
                            />
                          ))}
                          {seats.length === 0 && future && !day.closed ? (
                            <button
                              type="button"
                              className="h-4 w-4"
                              aria-label={displayName(code)}
                              onClick={() => openForm("cell", code, day.ymd)}
                            />
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-3">
              <ProcedureLoadMatrixView
                matrix={loadMatrix}
                dayColumns={days.map((day) => day.ymd)}
                ownScroll={false}
                showLegend
                legendPlacement="below"
                emptyLabel={t("procedureLoadEmpty")}
                legendLow={t("procedureLoadLow")}
                legendHigh={t("procedureLoadHigh")}
              />
            </div>
          </div>
          {form && form.mode !== "procedure" ? formPanel : null}
        </div>
      </div>
    </ModalShell>
  );
}
