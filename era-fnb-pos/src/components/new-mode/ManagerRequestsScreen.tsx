"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import {
  decideManagerRequest,
  fetchManagerRequests,
  fetchManagerRequest,
  fetchPendingManagerRequestCount,
  withdrawManagerRequest,
} from "@/lib/api/manager-requests";
import { FnbApiError } from "@/lib/api/client";
import { bakuDateDisplay, bakuTimeLabel } from "@era/satellite-kit/time";
import { MANAGER_OPERATION_TYPES } from "@/lib/manager-operation-types";

type RequestRow = {
  id: string;
  operationType: string;
  status: string;
  reason?: string | null;
  createdAt: string;
  ticketId: string;
  sourceOutletId: string;
  authorStaffRosterId: string;
  paramsJson?: unknown;
  snapshotJson?: unknown;
  decidedByStaffRosterId?: string | null;
  decidedAt?: string | null;
};

type SnapshotShape = {
  ticketTotalAzn?: number;
  lines?: Array<{ id: string; description: string; qty: number; unitPriceAzn: number }>;
};

const TABS = ["pending", "approved", "rejected", "closed"] as const;

export default function ManagerRequestsScreen() {
  const t = useTranslations("newMode.managerRequests");
  const tc = useTranslations("common");
  const [tab, setTab] = useState<(typeof TABS)[number]>("pending");
  const [rows, setRows] = useState<RequestRow[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<RequestRow | null>(null);
  const [rejectComment, setRejectComment] = useState("");
  const [operationFilter, setOperationFilter] = useState("");
  const [waiterFilter, setWaiterFilter] = useState("");
  const [ticketMeta, setTicketMeta] = useState<
    Record<string, { tableCode?: string; dayNo?: number | null; outletCode?: string }>
  >({});

  const tabLabel = (key: (typeof TABS)[number]) => {
    switch (key) {
      case "pending":
        return t("tabPending");
      case "approved":
        return t("tabApproved");
      case "rejected":
        return t("tabRejected");
      default:
        return t("tabClosed");
    }
  };

  const opLabel = (op: string) => {
    if ((MANAGER_OPERATION_TYPES as readonly string[]).includes(op)) {
      return t(`operations.${op as (typeof MANAGER_OPERATION_TYPES)[number]}`);
    }
    return op;
  };

  const statusLabel = (status: string) => {
    const known = ["PENDING", "APPROVED", "REJECTED", "WITHDRAWN", "STALE", "EXPIRED"] as const;
    if ((known as readonly string[]).includes(status)) {
      return t(`status.${status as (typeof known)[number]}`);
    }
    return status;
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      const [{ data }, pending] = await Promise.all([
        fetchManagerRequests({
          tab,
          operationType: operationFilter || undefined,
          waiterId: waiterFilter || undefined,
        }),
        fetchPendingManagerRequestCount(),
      ]);
      setRows((data.requests as RequestRow[]) ?? []);
      setPendingCount(pending.data.count ?? 0);
    } catch {
      setError(t("retry"));
    }
  }, [tab, operationFilter, waiterFilter, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const ticketMetaLoaded = useRef(new Set<string>());

  useEffect(() => {
    const missing = rows
      .map((r) => r.ticketId)
      .filter((id) => !ticketMetaLoaded.current.has(id));
    if (missing.length === 0) return;
    void Promise.all(
      [...new Set(missing)].map(async (ticketId) => {
        const res = await fetch(`/api/tickets/${ticketId}`);
        if (!res.ok) return null;
        const d = (await res.json()) as {
          table?: { code?: string };
          dayNo?: number | null;
          outlet?: { code?: string };
        };
        return {
          ticketId,
          tableCode: d.table?.code,
          dayNo: d.dayNo,
          outletCode: d.outlet?.code,
        };
      }),
    ).then((list) => {
      setTicketMeta((prev) => {
        const next = { ...prev };
        for (const row of list) {
          if (!row) continue;
          ticketMetaLoaded.current.add(row.ticketId);
          next[row.ticketId] = {
            tableCode: row.tableCode,
            dayNo: row.dayNo,
            outletCode: row.outletCode,
          };
        }
        return next;
      });
    });
  }, [rows]);

  const waiterOptions = useMemo(() => {
    const set = new Set(rows.map((r) => r.authorStaffRosterId));
    return [...set];
  }, [rows]);

  function amountSummary(row: RequestRow): string {
    const snap = row.snapshotJson as SnapshotShape | null | undefined;
    if (snap?.ticketTotalAzn != null) {
      return Number(snap.ticketTotalAzn).toFixed(2);
    }
    return "—";
  }

  function snapshotLines(row: RequestRow): NonNullable<SnapshotShape["lines"]> {
    const snap = row.snapshotJson as SnapshotShape | null | undefined;
    return Array.isArray(snap?.lines) ? snap.lines : [];
  }

  async function approve(id: string) {
    setBusy(true);
    try {
      await decideManagerRequest(id, { approve: true });
      showSuccess(tc("success"));
      setSelected(null);
      await load();
    } catch (err) {
      const code = err instanceof FnbApiError ? err.body.code : undefined;
      showApiError(
        err instanceof FnbApiError ? err.body : {},
        code === "REQUEST_ALREADY_DECIDED" ? t("conflict") : tc("failed"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function reject(id: string) {
    if (!rejectComment.trim()) {
      showApiError({ error: t("rejectComment") });
      return;
    }
    setBusy(true);
    try {
      await decideManagerRequest(id, { approve: false, comment: rejectComment.trim() });
      showSuccess(tc("success"));
      setSelected(null);
      setRejectComment("");
      await load();
    } catch (err) {
      showApiError(err instanceof FnbApiError ? err.body : {}, tc("failed"));
    } finally {
      setBusy(false);
    }
  }

  async function withdraw(id: string) {
    setBusy(true);
    try {
      await withdrawManagerRequest(id);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function openDetail(row: RequestRow) {
    setSelected(row);
    try {
      const { data } = await fetchManagerRequest(row.id);
      if (data.request) setSelected(data.request as RequestRow);
    } catch {
      /* keep list row */
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col p-4">
      <h1 className="text-xl font-semibold">{t("title")}</h1>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="text-xs text-[#7F8C8D]">
          {t("filterOperation")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1 block min-h-11 text-sm`}
            value={operationFilter}
            onChange={(e) => setOperationFilter(e.target.value)}
          >
            <option value="">{t("filterAll")}</option>
            {MANAGER_OPERATION_TYPES.map((op) => (
              <option key={op} value={op}>
                {opLabel(op)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-[#7F8C8D]">
          {t("filterWaiter")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1 block min-h-11 text-sm`}
            value={waiterFilter}
            onChange={(e) => setWaiterFilter(e.target.value)}
          >
            <option value="">{t("filterAll")}</option>
            {waiterOptions.map((id) => (
              <option key={id} value={id}>
                {id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
        <span className="text-xs text-[#7F8C8D]">{t("filterPeriod")}: {t("periodBusinessDay")}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {TABS.map((key) => (
          <button
            key={key}
            type="button"
            className={`min-h-11 rounded-lg border px-3 text-sm font-semibold ${
              tab === key ? "border-[#2980B9] bg-[#EAF3FB]" : ""
            }`}
            onClick={() => setTab(key)}
          >
            {tabLabel(key)}
            {key === "pending" ? ` (${pendingCount})` : ""}
          </button>
        ))}
      </div>
      {error ? (
        <button type="button" className={`${SECONDARY_BUTTON_CLASS} mt-3`} onClick={() => void load()}>
          {error}
        </button>
      ) : null}
      <div className="mt-3 flex-1 overflow-auto rounded border border-[#EBEDF0]">
        <table className="w-full min-w-[48rem] border-collapse text-left text-xs">
          <thead className="sticky top-0 bg-[#F4F6F7]">
            <tr>
              <th className="p-2 font-semibold">{t("colTime")}</th>
              <th className="p-2 font-semibold">{t("colOutlet")}</th>
              <th className="p-2 font-semibold">{t("colTable")}</th>
              <th className="p-2 font-semibold">{t("colCheck")}</th>
              <th className="p-2 font-semibold">{t("colOperation")}</th>
              <th className="p-2 font-semibold">{t("colAuthor")}</th>
              <th className="p-2 font-semibold">{t("colAmount")}</th>
              <th className="p-2 font-semibold">{t("colReason")}</th>
              <th className="p-2 font-semibold">{t("colStatus")}</th>
              <th className="p-2 font-semibold">{t("colDecided")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={10} className="p-4 text-[#7F8C8D]">
                  {t("empty")}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const meta = ticketMeta[row.ticketId];
                return (
                  <tr
                    key={row.id}
                    className="cursor-pointer border-t border-[#EBEDF0] hover:bg-[#F9FAFB]"
                    onClick={() => void openDetail(row)}
                  >
                    <td className="p-2 whitespace-nowrap">
                      <div>{bakuDateDisplay(row.createdAt)}</div>
                      <div className="text-[#7F8C8D]">{bakuTimeLabel(row.createdAt)}</div>
                    </td>
                    <td className="p-2">{meta?.outletCode ?? row.sourceOutletId.slice(0, 6)}</td>
                    <td className="p-2">{meta?.tableCode ?? "—"}</td>
                    <td className="p-2">#{meta?.dayNo ?? row.ticketId.slice(0, 6)}</td>
                    <td className="p-2">{opLabel(row.operationType)}</td>
                    <td className="p-2 font-mono text-[0.6875rem]">{row.authorStaffRosterId.slice(0, 8)}</td>
                    <td className="p-2 tabular-nums">{amountSummary(row)}</td>
                    <td className="p-2 max-w-[8rem] truncate">{row.reason ?? "—"}</td>
                    <td className="p-2">{statusLabel(row.status)}</td>
                    <td className="p-2 whitespace-nowrap">
                      {row.decidedAt ? (
                        <>
                          <div className="font-mono text-[0.6875rem]">
                            {row.decidedByStaffRosterId?.slice(0, 8) ?? "—"}
                          </div>
                          <div className="text-[#7F8C8D]">
                            {bakuDateDisplay(row.decidedAt)} {bakuTimeLabel(row.decidedAt)}
                          </div>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {selected ? (
        <div className="mt-3 max-h-48 overflow-y-auto rounded border border-[#D5DADF] p-3">
          <p className="font-semibold">{opLabel(selected.operationType)}</p>
          {selected.reason ? <p className="text-sm">{selected.reason}</p> : null}
          <p className="mt-2 text-xs font-semibold text-[#7F8C8D]">{t("beforeAfter")}</p>
          <ul className="mt-1 list-none space-y-1 p-0 text-xs">
            {snapshotLines(selected).map((line) => (
              <li key={line.id}>
                {line.qty}× {line.description} · {Number(line.unitPriceAzn).toFixed(2)}
              </li>
            ))}
          </ul>
          {tab === "pending" ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                disabled={busy}
                onClick={() => void approve(selected.id)}
              >
                {t("approve")}
              </button>
              <input
                className={`${MODAL_INPUT_CLASS} min-h-11 flex-1 text-sm`}
                placeholder={t("rejectComment")}
                value={rejectComment}
                maxLength={200}
                onChange={(e) => setRejectComment(e.target.value)}
              />
              <button
                type="button"
                className={SECONDARY_BUTTON_CLASS}
                disabled={busy}
                onClick={() => void reject(selected.id)}
              >
                {t("reject")}
              </button>
              <button
                type="button"
                className={SECONDARY_BUTTON_CLASS}
                disabled={busy}
                onClick={() => void withdraw(selected.id)}
              >
                {t("withdraw")}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}