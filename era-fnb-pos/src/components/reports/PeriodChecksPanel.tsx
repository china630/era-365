"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { bakuDateKey, bakuDateTimeDisplay } from "@era/satellite-kit/time";
import {
  CatalogField,
  type CatalogFieldKind,
  DatePicker,
  EraListFilterBar,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { CARD_CLASS } from "@/lib/design-system";
import ClosedTicketActions from "@/components/ClosedTicketActions";
import {
  fetchOpenTickets,
  OpenTicketsModal,
  type OpenTicketRow,
} from "@/components/new-mode/NewModeOpsModals";

type TabId = "all" | "open" | "closed" | "discounted" | "refund" | "cancelled";

type Row = {
  id: string;
  dayNo: number | null;
  openedAt: string;
  closedAt: string | null;
  outletCode: string;
  tableCode: string | null;
  waiterLabel: string | null;
  covers: number;
  paymentMethod: string | null;
  discountAzn: number;
  totalAzn: number;
  listStatus: string;
  fiscalStatus: string;
  status: string;
};

type Report = {
  rows: Row[];
  total: number;
  page: number;
  pageSize: number;
  tabCounts: Record<TabId, number>;
  totals: {
    closedCount: number;
    revenueAzn: number;
    discountAzn: number;
    refundAzn: number;
  };
  fromYmd: string;
  toYmd: string;
  canPickOutlet?: boolean;
  outletId?: string;
};

type OutletOpt = { value: string; label: string };

export default function PeriodChecksPanel({ backHref }: { backHref: string }) {
  const t = useTranslations("checksPeriod");
  const tc = useTranslations("common");
  const [fromYmd, setFromYmd] = useState("");
  const [toYmd, setToYmd] = useState("");
  const [tab, setTab] = useState<TabId>("all");
  const [page, setPage] = useState(1);
  const [table, setTable] = useState("");
  const [waiter, setWaiter] = useState("");
  const [checkNo, setCheckNo] = useState("");
  const [method, setMethod] = useState("");
  const [outletId, setOutletId] = useState("");
  const [outlets, setOutlets] = useState<OutletOpt[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [checkId, setCheckId] = useState<string | null>(null);
  const [checkDetail, setCheckDetail] = useState<Record<string, unknown> | null>(null);
  const [openTicketsOpen, setOpenTicketsOpen] = useState(false);
  const [openTicketRows, setOpenTicketRows] = useState<OpenTicketRow[]>([]);

  const periodInvalid = useMemo(() => {
    if (!fromYmd || !toYmd) return false;
    return fromYmd > toYmd;
  }, [fromYmd, toYmd]);

  const paymentMethodOptions = useMemo(
    () =>
      [
        "CASH",
        "CARD",
        "TRANSFER",
        "ROOM",
        "LIMIT",
        "MIXED",
        "IKRAM",
        "CARI",
      ] as const,
    [],
  );

  const queryBase = useCallback(() => {
    const p = new URLSearchParams();
    if (fromYmd && toYmd) {
      p.set("from", fromYmd);
      p.set("to", toYmd);
    }
    p.set("tab", tab);
    p.set("page", String(page));
    if (table.trim()) p.set("table", table.trim());
    if (waiter.trim()) p.set("waiter", waiter.trim());
    if (checkNo.trim()) p.set("checkNo", checkNo.trim());
    if (method) p.set("method", method);
    if (outletId) p.set("outletId", outletId);
    return p;
  }, [checkNo, fromYmd, method, outletId, page, tab, table, toYmd, waiter]);

  const load = useCallback(async () => {
    if (periodInvalid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    const p = queryBase();
    if (!fromYmd || !toYmd) {
      p.delete("from");
      p.delete("to");
    }
    const res = await fetch(`/api/checks/period?${p.toString()}`);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      setLoadError(true);
      setReport(null);
      setLoading(false);
      showApiError(data, t("loadFailed"));
      return;
    }
    setReport(data as Report);
    if (data.fromYmd && data.fromYmd !== fromYmd) setFromYmd(data.fromYmd);
    if (data.toYmd && data.toYmd !== toYmd) setToYmd(data.toYmd);
    if (data.canPickOutlet && data.outletId) {
      setOutletId((prev) => prev || String(data.outletId));
    }
    setLoading(false);
  }, [fromYmd, periodInvalid, queryBase, t, toYmd]);

  useEffect(() => {
    void fetch("/api/outlets")
      .then((r) => r.json())
      .then((data) => {
        const list = Array.isArray(data?.outlets) ? data.outlets : [];
        setOutlets(
          list.map((o: { id: string; code: string; name: string }) => ({
            value: o.id,
            label: `${o.code} — ${o.name}`,
          })),
        );
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function resetFilters() {
    if (report?.fromYmd) {
      setFromYmd(report.fromYmd);
      setToYmd(report.toYmd ?? report.fromYmd);
    }
    setTable("");
    setWaiter("");
    setCheckNo("");
    setMethod("");
    setPage(1);
    setTab("all");
  }

  async function openCheck(id: string) {
    const res = await fetch(`/api/tickets/${id}`);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showApiError(data, tc("failed"));
      return;
    }
    setCheckId(id);
    setCheckDetail(data as Record<string, unknown>);
  }

  async function exportCsv() {
    const p = queryBase();
    p.set("format", "csv");
    window.location.href = `/api/checks/period?${p.toString()}`;
  }

  const tabs: TabId[] = ["all", "open", "closed", "discounted", "refund", "cancelled"];
  const totalPages = report ? Math.max(1, Math.ceil(report.total / report.pageSize)) : 1;

  return (
    <ReportsPeriodShell backHref={backHref} title={t("title")}>
      <EraListFilterBar>
        <div className="flex flex-wrap items-end gap-3">
          <DatePicker label={t("from")} value={fromYmd} placeholder={tc("datePlaceholder")} onChange={(v) => v && setFromYmd(v)} />
          <DatePicker label={t("to")} value={toYmd} placeholder={tc("datePlaceholder")} onChange={(v) => v && setToYmd(v)} />
          <CatalogField kind={"SHORT_TEXT" as CatalogFieldKind} label={t("table")} value={table} onChange={(v) => setTable(String(v ?? ""))} />
          <CatalogField kind={"SHORT_TEXT" as CatalogFieldKind} label={t("waiter")} value={waiter} onChange={(v) => setWaiter(String(v ?? ""))} />
          <CatalogField kind={"SHORT_TEXT" as CatalogFieldKind} label={t("checkNo")} value={checkNo} onChange={(v) => setCheckNo(String(v ?? ""))} />
          <CatalogField
            kind="CLOSED_SMALL"
            label={t("method")}
            value={method}
            options={[
              { value: "", label: t("methodAny") },
              ...paymentMethodOptions.map((code) => ({
                value: code,
                label: t(`method_${code}`),
              })),
            ]}
            onChange={(v) => setMethod(String(v ?? ""))}
          />
          {report?.canPickOutlet && outlets.length > 0 ? (
            <CatalogField
              kind="ENTITY_REF"
              label={t("outlet")}
              value={outletId}
              options={[{ value: "", label: t("outletDefault") }, ...outlets]}
              onChange={(v) => setOutletId(String(v ?? ""))}
            />
          ) : null}
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={periodInvalid}
            onClick={() => {
              setPage(1);
              void load();
            }}
          >
            {t("apply")}
          </button>
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={resetFilters}>
            {t("reset")}
          </button>
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void exportCsv()} disabled={periodInvalid}>
            {t("exportCsv")}
          </button>
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() => {
              void fetchOpenTickets(report?.outletId || outletId || undefined).then((rows) => {
                setOpenTicketRows(rows);
                setOpenTicketsOpen(true);
              });
            }}
          >
            {t("allOpen")}
          </button>
        </div>
      </EraListFilterBar>

      <div className="mt-3 flex flex-wrap gap-2">
        {tabs.map((id) => (
          <button
            key={id}
            type="button"
            className={`h-11 rounded-lg px-3 text-sm font-semibold ${
              tab === id ? "bg-[#2980B9] text-white" : "border border-[#D5DADF] bg-white"
            }`}
            onClick={() => {
              setTab(id);
              setPage(1);
            }}
          >
            {t(`tab_${id}`)} ({report?.tabCounts?.[id] ?? 0})
          </button>
        ))}
      </div>

      <div className={`${CARD_CLASS} mt-4 overflow-auto`}>
        {loading ? <p className="p-4 text-sm text-[#7F8C8D]">{t("loading")}</p> : null}
        {loadError ? (
          <div className="p-4">
            <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void load()}>
              {t("retry")}
            </button>
          </div>
        ) : null}
        {!loading && !loadError && report?.rows.length === 0 ? (
          <p className="p-4 text-sm text-[#7F8C8D]">{t("empty")}</p>
        ) : null}
        {report && report.rows.length > 0 ? (
          <table className="w-full min-w-[56rem] text-left text-sm">
            <thead className="bg-[#F4F6F7] text-xs uppercase text-[#7F8C8D]">
              <tr>
                <th className="px-2 py-2">#</th>
                <th className="px-2 py-2">{t("colDate")}</th>
                <th className="px-2 py-2">{t("colOutlet")}</th>
                <th className="px-2 py-2">{t("colOpened")}</th>
                <th className="px-2 py-2">{t("colClosed")}</th>
                <th className="px-2 py-2">{t("colTable")}</th>
                <th className="px-2 py-2">{t("colWaiter")}</th>
                <th className="px-2 py-2">{t("colGuests")}</th>
                <th className="px-2 py-2">{t("colMethod")}</th>
                <th className="px-2 py-2">{t("colDiscount")}</th>
                <th className="px-2 py-2">{t("colAmount")}</th>
                <th className="px-2 py-2">{t("colStatus")}</th>
                <th className="px-2 py-2">{t("colFiscal")}</th>
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row) => (
                <tr
                  key={row.id}
                  className="cursor-pointer border-t border-[#EBEDF0] hover:bg-[#F9FBFC]"
                  onClick={() => void openCheck(row.id)}
                >
                  <td className="px-2 py-2">{row.dayNo ?? "—"}</td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    {bakuDateKey(new Date(row.closedAt ?? row.openedAt))}
                  </td>
                  <td className="px-2 py-2">{row.outletCode}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{bakuDateTimeDisplay(row.openedAt)}</td>
                  <td className="px-2 py-2 whitespace-nowrap">
                    {row.closedAt ? bakuDateTimeDisplay(row.closedAt) : "—"}
                  </td>
                  <td className="px-2 py-2">{row.tableCode ?? "—"}</td>
                  <td className="px-2 py-2">{row.waiterLabel ?? "—"}</td>
                  <td className="px-2 py-2">{row.covers}</td>
                  <td className="px-2 py-2">{row.paymentMethod ?? "—"}</td>
                  <td className="px-2 py-2">{row.discountAzn.toFixed(2)}</td>
                  <td className="px-2 py-2 font-semibold">{row.totalAzn.toFixed(2)}</td>
                  <td className="px-2 py-2">{t(`status_${row.listStatus}`)}</td>
                  <td className="px-2 py-2">{row.fiscalStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </div>

      {report ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p>
            {t("totals", {
              closed: report.totals.closedCount,
              revenue: report.totals.revenueAzn.toFixed(2),
              discount: report.totals.discountAzn.toFixed(2),
              refund: report.totals.refundAzn.toFixed(2),
            })}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              className={SECONDARY_BUTTON_CLASS}
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              {t("prev")}
            </button>
            <span className="flex items-center px-2">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              className={SECONDARY_BUTTON_CLASS}
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              {t("next")}
            </button>
          </div>
        </div>
      ) : null}

      <ModalShell open={Boolean(checkId)} onClose={() => setCheckId(null)} title={t("cardTitle")}>
        {checkDetail ? (
          <CheckCardBody detail={checkDetail} ticketId={checkId!} onDone={() => void openCheck(checkId!)} />
        ) : null}
      </ModalShell>
      <OpenTicketsModal
        open={openTicketsOpen}
        rows={openTicketRows}
        onClose={() => setOpenTicketsOpen(false)}
        onSelect={(row) => {
          setOpenTicketsOpen(false);
          window.location.href = `/floor?ticket=${encodeURIComponent(row.id)}`;
        }}
      />
    </ReportsPeriodShell>
  );
}

function CheckCardBody({
  detail,
  ticketId,
  onDone,
}: {
  detail: Record<string, unknown>;
  ticketId: string;
  onDone: () => void;
}) {
  const t = useTranslations("checksPeriod");
  const lines = Array.isArray(detail.lines)
    ? (detail.lines as Array<{
        id: string;
        description: string;
        qty: number;
        unitPriceAzn: number;
        kitchenStatus?: string;
        movedFromTicketId?: string | null;
        lineOp?: string;
        lineOpBy?: string | null;
        lineOpAt?: string | null;
        lineOpReason?: {
          code?: string;
          labelAz?: string;
          labelRu?: string;
          labelEn?: string;
          requiresManager?: boolean;
        } | null;
        modifiers?: Array<{ id: string; name: string; priceDeltaAzn?: number | string }>;
      }>).filter((l) => l.kitchenStatus !== "VOID")
    : [];
  const confirmationLines = lines.filter((l) => (l.lineOp ?? "NONE") !== "NONE");
  const managerRequestHistory = Array.isArray(detail.managerRequestHistory)
    ? (detail.managerRequestHistory as Array<{
        id: string;
        operationType: string;
        status: string;
        createdAt: string;
        decidedAt?: string | null;
        decisionComment?: string | null;
        authorLabel?: string;
        decidedByLabel?: string | null;
      }>)
    : [];
  const managerRequestStatusLabel = (status: string) => {
    const map: Record<string, string> = {
      APPROVED: t("managerRequestStatus_APPROVED"),
      REJECTED: t("managerRequestStatus_REJECTED"),
      WITHDRAWN: t("managerRequestStatus_WITHDRAWN"),
      STALE: t("managerRequestStatus_STALE"),
      EXPIRED: t("managerRequestStatus_EXPIRED"),
    };
    return map[status] ?? status;
  };
  const movedLines = Array.isArray(detail.movedLines)
    ? (detail.movedLines as Array<{ id: string; description: string; qty: number }>)
    : [];
  const mergedInto = detail.mergedIntoTicket as { id?: string } | null | undefined;
  const payments = Array.isArray(detail.payments) ? detail.payments : [];
  const status = String(detail.status ?? "");
  const firstPay = payments.find(
    (p: { status?: string; id?: string }) => (p.status ?? "APPROVED") === "APPROVED",
  ) as { id?: string } | undefined;

  return (
    <div className="space-y-3">
      <ul className="list-none space-y-2 p-0 text-sm">
        {lines.map((line) => (
          <li key={line.id}>
            <span className="font-medium">
              {line.description} × {line.qty} — {Number(line.unitPriceAzn).toFixed(2)} AZN
            </span>
            {line.movedFromTicketId ? (
              <p className="m-0 text-xs text-[#7F8C8D]">{t("lineMovedFrom", { id: line.movedFromTicketId.slice(0, 8) })}</p>
            ) : null}
            {line.modifiers?.length ? (
              <ul className="m-0 mt-1 list-disc pl-5 text-xs text-[#5D6D7E]">
                {line.modifiers.map((mod) => (
                  <li key={mod.id}>
                    {mod.name}
                    {mod.priceDeltaAzn != null ? ` (+${Number(mod.priceDeltaAzn).toFixed(2)})` : ""}
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
      {managerRequestHistory.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold">{t("managerRequestHistoryTitle")}</h3>
          <ul className="list-none space-y-2 p-0 text-sm text-[#5D6D7E]">
            {managerRequestHistory.map((row) => (
              <li key={row.id}>
                <span className="font-medium text-[#2C3E50]">
                  {t("managerRequestEntry", {
                    operation: row.operationType,
                    status: managerRequestStatusLabel(row.status),
                  })}
                </span>
                <p className="m-0 text-xs text-[#7F8C8D]">
                  {t("managerRequestMeta", {
                    author: row.authorLabel ?? "—",
                    decider: row.decidedByLabel ?? "—",
                    at: row.decidedAt ? bakuDateTimeDisplay(row.decidedAt) : bakuDateTimeDisplay(row.createdAt),
                  })}
                </p>
                {row.decisionComment ? (
                  <p className="m-0 text-xs">{t("confirmationReason", { reason: row.decisionComment })}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {confirmationLines.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold">{t("confirmationHistoryTitle")}</h3>
          <ul className="list-none space-y-2 p-0 text-sm text-[#5D6D7E]">
            {confirmationLines.map((line) => {
              const reasonLabel =
                line.lineOpReason?.labelRu ??
                line.lineOpReason?.labelAz ??
                line.lineOpReason?.code ??
                "";
              return (
                <li key={`conf-${line.id}`}>
                  <span className="font-medium text-[#2C3E50]">
                    {t("confirmationEntry", {
                      op: line.lineOp ?? "—",
                      item: line.description,
                    })}
                  </span>
                  {reasonLabel ? (
                    <p className="m-0 text-xs">{t("confirmationReason", { reason: reasonLabel })}</p>
                  ) : null}
                  {line.lineOpBy || line.lineOpAt ? (
                    <p className="m-0 text-xs text-[#7F8C8D]">
                      {line.lineOpBy ?? "—"}
                      {line.lineOpAt ? ` · ${bakuDateTimeDisplay(line.lineOpAt)}` : ""}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {movedLines.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold">{t("movedLinesTitle")}</h3>
          <ul className="list-none p-0 text-sm text-[#7F8C8D]">
            {movedLines.map((line) => (
              <li key={line.id}>
                {line.description} × {line.qty}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {mergedInto?.id ? (
        <p className="text-sm text-[#7F8C8D]">{t("mergedInto", { id: mergedInto.id.slice(0, 8) })}</p>
      ) : null}
      {payments.length ? (
        <div>
          <h3 className="text-sm font-semibold">{t("payments")}</h3>
          <ul className="list-none p-0 text-sm">
            {payments.map((p: { id: string; method: string; amountAzn: number; status: string }) => (
              <li key={p.id}>
                {p.method} — {Number(p.amountAzn).toFixed(2)} ({p.status})
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {status === "OPEN" || status === "HELD" ? (
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          onClick={() => {
            window.location.href = `/floor?ticket=${encodeURIComponent(ticketId)}`;
          }}
        >
          {t("openOnOrder")}
        </button>
      ) : (
        <ClosedTicketActions
          ticketId={ticketId}
          paymentId={typeof firstPay?.id === "string" ? firstPay.id : null}
          onDone={onDone}
        />
      )}
    </div>
  );
}

function ReportsPeriodShell({
  backHref,
  title,
  children,
}: {
  backHref: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex h-[100dvh] flex-col bg-[#F4F6F7]">
      <div className="border-b border-[#D5DADF] bg-white px-4 py-3">
        <PageHeader
          title={title}
          actions={
            <a href={backHref} className={SECONDARY_BUTTON_CLASS}>
              ←
            </a>
          }
        />
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4">{children}</div>
    </div>
  );
}