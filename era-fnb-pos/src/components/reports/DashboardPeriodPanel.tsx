"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  CatalogField,
  DatePicker,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { CARD_CLASS } from "@/lib/design-system";

type Preset = "today" | "yesterday" | "week" | "custom";

type Report = {
  cards: {
    closedRevenueAzn: number;
    openTotalAzn: number;
    closedCount: number;
    averageCheckAzn: number;
    guestCount: number;
    averagePerGuestAzn: number;
    discountAzn: number;
    refundAzn: number;
  };
  byPaymentMethod: Array<{ method: string; count: number; amountAzn: number }>;
  byWaiter: Array<{ waiter: string; checks: number; guests: number; amountAzn: number }>;
  byCategory: Array<{ category: string; qty: number; amountAzn: number }>;
  topDishes: Array<{ dish: string; qty: number; amountAzn: number }>;
  byHour: Array<{ hour: string; checks: number; amountAzn: number }>;
  range: { fromYmd: string; toYmd: string };
  canPickOutlet?: boolean;
  outletId?: string;
};

type OutletOpt = { value: string; label: string };

export default function DashboardPeriodPanel({ backHref }: { backHref: string }) {
  const t = useTranslations("dashboardPeriod");
  const tc = useTranslations("common");
  const [preset, setPreset] = useState<Preset>("today");
  const [fromYmd, setFromYmd] = useState("");
  const [toYmd, setToYmd] = useState("");
  /** User-selected outlet; omit on first fetch so API default does not retrigger load. */
  const [pickerOutletId, setPickerOutletId] = useState("");
  /** Last outlet id returned by the API (display only until user picks another). */
  const [resolvedOutletId, setResolvedOutletId] = useState("");
  const [outlets, setOutlets] = useState<OutletOpt[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    const p = new URLSearchParams({ preset });
    if (preset === "custom") {
      if (fromYmd) p.set("from", fromYmd);
      if (toYmd) p.set("to", toYmd);
    }
    if (pickerOutletId) p.set("outletId", pickerOutletId);
    const res = await fetch(`/api/dashboard/period?${p.toString()}`);
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      setLoadError(true);
      setReport(null);
      setLoading(false);
      showApiError(data, t("loadFailed"));
      return;
    }
    setReport(data as Report);
    if (preset === "custom") {
      if (data.range?.fromYmd && data.range.fromYmd !== fromYmd) setFromYmd(data.range.fromYmd);
      if (data.range?.toYmd && data.range.toYmd !== toYmd) setToYmd(data.range.toYmd);
    }
    if (data.outletId) {
      setResolvedOutletId(String(data.outletId));
    }
    setLoading(false);
  }, [fromYmd, pickerOutletId, preset, t, toYmd]);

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

  function exportCsv() {
    const p = new URLSearchParams({ preset, format: "csv" });
    if (preset === "custom") {
      if (fromYmd) p.set("from", fromYmd);
      if (toYmd) p.set("to", toYmd);
    }
    const outletForExport = pickerOutletId || resolvedOutletId;
    if (outletForExport) p.set("outletId", outletForExport);
    window.location.href = `/api/dashboard/period?${p.toString()}`;
  }

  const cards = report?.cards;
  const noSales = cards && cards.closedCount === 0 && cards.closedRevenueAzn === 0;

  return (
    <div className="flex h-[100dvh] flex-col bg-[#F4F6F7]">
      <div className="border-b border-[#D5DADF] bg-white px-4 py-3">
        <PageHeader
          title={t("title")}
          actions={
            <a href={backHref} className={SECONDARY_BUTTON_CLASS}>
              ←
            </a>
          }
        />
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        <div className="flex flex-wrap gap-2">
          {(["today", "yesterday", "week", "custom"] as Preset[]).map((id) => (
            <button
              key={id}
              type="button"
              className={`h-11 rounded-lg px-3 text-sm font-semibold ${
                preset === id ? "bg-[#2980B9] text-white" : "border border-[#D5DADF] bg-white"
              }`}
              onClick={() => setPreset(id)}
            >
              {t(`preset_${id}`)}
            </button>
          ))}
        </div>
        {preset === "custom" ? (
          <div className="mt-3 flex flex-wrap gap-3">
            <DatePicker label={t("from")} value={fromYmd} placeholder={tc("datePlaceholder")} onChange={(v) => v && setFromYmd(v)} />
            <DatePicker label={t("to")} value={toYmd} placeholder={tc("datePlaceholder")} onChange={(v) => v && setToYmd(v)} />
          </div>
        ) : null}
        {report?.canPickOutlet && outlets.length > 0 ? (
          <div className="mt-3 max-w-md">
            <CatalogField
              kind="ENTITY_REF"
              label={t("outlet")}
              value={pickerOutletId || resolvedOutletId}
              options={outlets}
              onChange={(v) => setPickerOutletId(String(v ?? ""))}
            />
          </div>
        ) : null}
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => void load()}>
            {t("refresh")}
          </button>
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={exportCsv}>
            {t("exportCsv")}
          </button>
        </div>

        {loading ? <p className="mt-4 text-sm text-[#7F8C8D]">{t("loading")}</p> : null}
        {loadError ? (
          <button type="button" className={`${SECONDARY_BUTTON_CLASS} mt-4`} onClick={() => void load()}>
            {t("retry")}
          </button>
        ) : null}

        {cards ? (
          <>
            {noSales ? <p className="mt-4 text-sm text-[#7F8C8D]">{t("noSales")}</p> : null}
            <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label={t("cardRevenue")} value={`${cards.closedRevenueAzn.toFixed(2)} AZN`} />
              <StatCard label={t("cardOpen")} value={`${cards.openTotalAzn.toFixed(2)} AZN`} />
              <StatCard label={t("cardChecks")} value={String(cards.closedCount)} />
              <StatCard label={t("cardAvgCheck")} value={`${cards.averageCheckAzn.toFixed(2)} AZN`} />
              <StatCard label={t("cardGuests")} value={String(cards.guestCount)} />
              <StatCard label={t("cardAvgGuest")} value={`${cards.averagePerGuestAzn.toFixed(2)} AZN`} />
              <StatCard label={t("cardDiscount")} value={`${cards.discountAzn.toFixed(2)} AZN`} />
              <StatCard label={t("cardRefund")} value={`${cards.refundAzn.toFixed(2)} AZN`} />
            </div>
            <TableBlock
              title={t("byPayment")}
              headers={[t("colPaymentMethod"), t("colCount"), t("colAmount")]}
              rows={report.byPaymentMethod.map((r) => [r.method, String(r.count), r.amountAzn.toFixed(2)])}
            />
            <TableBlock
              title={t("byWaiter")}
              headers={[t("colWaiter"), t("colChecks"), t("colGuests"), t("colAmount")]}
              rows={report.byWaiter.map((r) => [r.waiter, String(r.checks), String(r.guests), r.amountAzn.toFixed(2)])}
            />
            <TableBlock
              title={t("byCategory")}
              headers={[t("colCategory"), t("colQty"), t("colAmount")]}
              rows={report.byCategory.map((r) => [r.category, String(r.qty), r.amountAzn.toFixed(2)])}
            />
            <TableBlock
              title={t("topDishes")}
              headers={[t("colDish"), t("colQty"), t("colAmount")]}
              rows={report.topDishes.map((r) => [r.dish, String(r.qty), r.amountAzn.toFixed(2)])}
            />
            <TableBlock
              title={t("byHour")}
              headers={[t("colHour"), t("colChecks"), t("colAmount")]}
              rows={report.byHour.map((r) => [r.hour, String(r.checks), r.amountAzn.toFixed(2)])}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className={`${CARD_CLASS} p-3`}>
      <p className="m-0 text-xs font-semibold uppercase text-[#7F8C8D]">{label}</p>
      <p className="m-0 mt-1 text-lg font-bold text-[#2C3E50]">{value}</p>
    </div>
  );
}

function TableBlock({
  title,
  headers,
  rows,
}: {
  title: string;
  headers: string[];
  rows: string[][];
}) {
  if (rows.length === 0) return null;
  return (
    <DashboardTableSection title={title}>
      <table className="w-full text-sm">
        <thead className="bg-[#F4F6F7] text-xs uppercase text-[#7F8C8D]">
          <tr>
            {headers.map((h) => (
              <th key={h} className="px-2 py-2 text-left">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i} className="border-t border-[#EBEDF0]">
              {cells.map((c, j) => (
                <td key={j} className="px-2 py-2">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </DashboardTableSection>
  );
}

function DashboardTableSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={`${CARD_CLASS} mt-4 overflow-auto p-3`}>
      <h2 className="m-0 text-sm font-semibold text-[#34495E]">{title}</h2>
      {children}
    </div>
  );
}