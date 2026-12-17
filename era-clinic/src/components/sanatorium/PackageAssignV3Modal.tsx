"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  ModalFooter,
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TABLE_ROW_ICON_BTN_CLASS,
  showApiError,
  TEXT_DANGER_CLASS,
  TEXT_MUTED_CLASS,
} from "@era/satellite-kit/ui";
import { CLINIC_PERMISSION } from "@/lib/auth/clinic-permissions";
import { useClinicAuth } from "@/hooks/useClinicAuth";

type CatalogRow = {
  code: string;
  name: string;
  blockCode: string;
  blockName: string;
  blockOrder: number;
  inPackageMenu: boolean;
  dayCap: number;
};

type Seat = {
  orderId: string;
  procedureCode: string;
  ymd: string;
  time: string;
  inPackage: boolean;
  paid: boolean;
  started: boolean;
};

type Miss = {
  procedureCode: string;
  procedureName: string;
  paidOnly: boolean;
  packageContinueAvailable: boolean;
  days: Array<{ ymd: string; reason: string }>;
};

type Plan = {
  version: string;
  stale?: boolean;
  asks: Array<{ kind: string; procedureCode: string; ymd?: string }>;
  placed: Array<{ procedureCode: string; ymd: string; inPackage: boolean }>;
  seats: Seat[];
  misses: Miss[];
  keptOld: Array<{ orderId: string; reason: string }>;
  days: Array<{ ymd: string; closed?: boolean; checkout?: boolean }>;
  windows: string[];
  catalog: CatalogRow[];
  todayYmd: string;
};

type RequestBody = {
  baseVersion?: string;
  lanes?: Array<{ procedureCode: string; autoTarget: number; kind: "package" | "paid" }>;
  cellAdds?: Array<{ procedureCode: string; ymd: string; time?: string; confirmedPaid?: boolean }>;
  cancels?: Array<{ orderId: string }>;
  moves?: Array<{ orderId: string; toYmd: string; time?: string }>;
  unplacedPaidAdds?: Array<{ procedureCode: string; ymd?: string; confirmed?: boolean }>;
  unplacedPackageContinue?: Array<{ procedureCode: string }>;
  answers?: { addAsPaid?: "paid" | "skip"; checkoutMorning?: "place" | "skip"; holes?: "continue" | "fresh" };
};

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: Plan & { error?: string; code?: string } }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw = await res.json().catch(() => ({}));
  const data = (raw?.data ?? raw) as Plan & { error?: string; code?: string };
  return { ok: res.ok, status: res.status, data };
}

function loadTone(count: number, windows: number): string {
  if (windows <= 0 || count <= 0) return "transparent";
  const ratio = count / windows;
  if (ratio < 0.34) return "#EAF6EA";
  if (ratio < 0.67) return "#FFF6E0";
  return "#FDEDEC";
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
  const { auth } = useClinicAuth();
  const canStorno = Boolean(auth?.permissions?.includes(CLINIC_PERMISSION.API_PROCEDURES_ISSUE_TICKET_WRITE));
  const [plan, setPlan] = useState<Plan | null>(null);
  const [request, setRequest] = useState<RequestBody>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dot, setDot] = useState<Seat | null>(null);
  const [stornoReason, setStornoReason] = useState("");
  const [moveSlots, setMoveSlots] = useState<Array<{ ymd: string; time: string }>>([]);

  const preview = useCallback(
    async (next: RequestBody) => {
      setBusy(true);
      setError(null);
      try {
        const result = await postJson(`/api/sanatorium/episodes/${episodeId}/package-assign/v3/preview`, next);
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
    [episodeId, tc],
  );

  useEffect(() => {
    if (!open) return;
    setDot(null);
    void preview({});
  }, [open, episodeId, preview]);

  const days = plan?.days ?? [];
  const blocks = useMemo(() => {
    const groups = new Map<string, { name: string; order: number; rows: CatalogRow[] }>();
    for (const row of plan?.catalog ?? []) {
      const current = groups.get(row.blockCode) ?? { name: row.blockName, order: row.blockOrder, rows: [] };
      current.rows.push(row);
      groups.set(row.blockCode, current);
    }
    return [...groups.values()].sort((a, b) => a.order - b.order);
  }, [plan]);

  function countOf(code: string, inPackage: boolean): number {
    return (plan?.seats ?? []).filter((seat) => seat.procedureCode === code && seat.inPackage === inPackage).length;
  }

  function setTarget(code: string, nextCount: number) {
    const lanes = (request.lanes ?? []).filter((lane) => lane.procedureCode !== code);
    lanes.push({ procedureCode: code, autoTarget: Math.max(0, nextCount), kind: "package" });
    void preview({ ...request, lanes });
  }

  async function save() {
    if (!plan) return;
    setBusy(true);
    try {
      const result = await postJson(`/api/sanatorium/episodes/${episodeId}/package-assign/v3/commit`, {
        ...request,
        baseVersion: plan.version,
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
      onSaved();
      onClose();
    } finally {
      setBusy(false);
    }
  }

  async function openMove(seat: Seat) {
    setDot(seat);
    const result = await postJson(`/api/sanatorium/episodes/${episodeId}/package-assign/v3/reschedule-options`, {
      orderId: seat.orderId,
    });
    setMoveSlots(result.ok ? ((result.data as unknown as { slots?: Array<{ ymd: string; time: string }> }).slots ?? []) : []);
  }

  async function storno(seat: Seat) {
    if (stornoReason.trim().length < 7) {
      setError(t("packageAssignReason"));
      return;
    }
    setBusy(true);
    try {
      const result = await postJson(`/api/sanatorium/episodes/${episodeId}/package-assign/v3/storno`, {
        orderId: seat.orderId,
        reason: stornoReason.trim(),
      });
      if (!result.ok) {
        showApiError(result.data, tc("failed"));
        return;
      }
      setDot(null);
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

  const paidRows = (plan?.catalog ?? []).filter((row) => countOf(row.code, false) > 0);

  return (
    <ModalShell
      open={open}
      title={t("packageAssignV3Title")}
      onClose={onClose}
      footer={
        <ModalFooter onCancel={onClose} onSubmit={() => void save()} busy={busy} submitLabel={t("packageAssignSave")} />
      }
    >
      <div className="space-y-3">
        {error ? <p className={`m-0 text-[13px] ${TEXT_DANGER_CLASS}`}>{error}</p> : null}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[12px]">
            <thead>
              <tr>
                <th className="p-1 text-left">{t("packageAssignByPackage")}</th>
                {days.map((day) => (
                  <th key={day.ymd} className={`p-1 font-medium ${TEXT_MUTED_CLASS}`}>
                    {day.ymd.slice(8)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {blocks.flatMap((block) => [
                  <tr key={`block-${block.name}`}>
                    <td colSpan={days.length + 1} className="px-1 pt-2 font-semibold">
                      {block.name}
                    </td>
                  </tr>,
                  ...block.rows.map((row) => (
                    <tr key={row.code}>
                      <td className="p-1">
                        <div className="flex items-center gap-1">
                          <span>{row.name}</span>
                          <button
                            type="button"
                            className={TABLE_ROW_ICON_BTN_CLASS}
                            aria-label={t("packageAssignByPackage")}
                            onClick={() => setTarget(row.code, countOf(row.code, true) - 1)}
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="min-w-4 text-center text-[#2980B9]">{countOf(row.code, true)}</span>
                          <button
                            type="button"
                            className={TABLE_ROW_ICON_BTN_CLASS}
                            aria-label={t("packageAssignByPackage")}
                            onClick={() => setTarget(row.code, countOf(row.code, true) + 1)}
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </td>
                      {days.map((day) => {
                        const seats = (plan?.seats ?? []).filter(
                          (seat) => seat.procedureCode === row.code && seat.ymd === day.ymd,
                        );
                        const occupied = (plan?.seats ?? []).filter((seat) => seat.ymd === day.ymd).length;
                        const future = day.ymd >= (plan?.todayYmd ?? "");
                        return (
                          <td key={day.ymd} className="p-1 text-center" style={{ background: loadTone(occupied, plan?.windows.length ?? 1) }}>
                            {seats.map((seat) => (
                              <button
                                key={seat.orderId}
                                type="button"
                                aria-label={seat.time}
                                disabled={!future || seat.started}
                                onClick={() => void openMove(seat)}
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
                                aria-label={row.name}
                                onClick={() =>
                                  void preview({
                                    ...request,
                                    cellAdds: [...(request.cellAdds ?? []), { procedureCode: row.code, ymd: day.ymd }],
                                  })
                                }
                              />
                            ) : null}
                          </td>
                        );
                      })}
                    </tr>
                  )),
              ])}
            </tbody>
          </table>
        </div>

        {paidRows.length > 0 ? (
          <div>
            <p className="m-0 font-semibold">{t("packageAssignPaidOverLimit")}</p>
            <p className={`m-0 text-[12px] ${TEXT_MUTED_CLASS}`}>{t("packageAssignFromPackageBlock")}</p>
            {paidRows.map((row) => (
              <p key={row.code} className="m-0 text-[13px] text-[#E74C3C]">
                {row.name} {t("packageAssignPaidCount", { count: countOf(row.code, false) })}
              </p>
            ))}
          </div>
        ) : null}

        {(plan?.misses ?? []).map((miss) => (
          <div key={miss.procedureCode} className="rounded border border-[#E5E7EB] p-2">
            <p className="m-0 font-medium">{miss.procedureName}</p>
            {miss.days.map((day) => (
              <div key={day.ymd} className="mt-1 flex flex-wrap items-center gap-2">
                <span>
                  {day.ymd}: {reasonLabel(day.reason)}
                </span>
                {day.reason === "day_full" ? (
                  <span className={TEXT_MUTED_CLASS}>{t("packageAssignPaidOnlyConsequence")}</span>
                ) : null}
                <button
                  type="button"
                  className={SECONDARY_BUTTON_CLASS}
                  onClick={() =>
                    void preview({
                      ...request,
                      unplacedPaidAdds: [
                        ...(request.unplacedPaidAdds ?? []),
                        { procedureCode: miss.procedureCode, ymd: day.ymd, confirmed: true },
                      ],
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
                    unplacedPaidAdds: [
                      ...(request.unplacedPaidAdds ?? []),
                      { procedureCode: miss.procedureCode, confirmed: true },
                    ],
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
                    unplacedPackageContinue: [
                      ...(request.unplacedPackageContinue ?? []),
                      { procedureCode: miss.procedureCode },
                    ],
                  })
                }
              >
                {t("packageAssignContinueFree")}
              </button>
            </div>
            <p className={`m-0 mt-1 text-[12px] ${TEXT_MUTED_CLASS}`}>{t("packageAssignAddAsPaidAsk")}</p>
          </div>
        ))}

        {dot ? (
          <div className="rounded border border-[#E5E7EB] p-2">
            <p className="m-0 text-[13px]">
              {dot.procedureCode} {dot.ymd} {dot.time}
            </p>
            {moveSlots.length === 0 ? <p className={`m-0 text-[12px] ${TEXT_MUTED_CLASS}`}>{t("packageAssignNoLegalSlot")}</p> : null}
            {moveSlots.map((slot) => (
              <button
                key={`${slot.ymd}-${slot.time}`}
                type="button"
                className={`${SECONDARY_BUTTON_CLASS} mr-1 mt-1`}
                onClick={() =>
                  void preview({
                    ...request,
                    moves: [...(request.moves ?? []), { orderId: dot.orderId, toYmd: slot.ymd, time: slot.time }],
                  })
                }
              >
                {slot.ymd} {slot.time}
              </button>
            ))}
            {!dot.paid ? (
              <button
                type="button"
                className={`${SECONDARY_BUTTON_CLASS} mt-2`}
                onClick={() => void preview({ ...request, cancels: [...(request.cancels ?? []), { orderId: dot.orderId }] })}
              >
                {tc("delete")}
              </button>
            ) : null}
            {dot.paid && canStorno ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  className="rounded border px-2 py-1 text-[13px]"
                  value={stornoReason}
                  onChange={(event) => setStornoReason(event.target.value)}
                  placeholder={t("packageAssignReason")}
                />
                <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void storno(dot)}>
                  {t("packageAssignStorno")}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </ModalShell>
  );
}
