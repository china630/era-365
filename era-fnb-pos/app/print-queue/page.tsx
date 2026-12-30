"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";
import { CARD_CLASS } from "@/lib/design-system";
import {
  CatalogField,
  ModalFooter,
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { fnbCan } from "@/lib/auth/permission-check";
import { shortTicketRef } from "@/lib/kitchen-ui.pure";
import { printJobLastErrorMessageKey } from "@/lib/print-job-last-error-i18n";

type PrintJobRow = {
  id: string;
  type: string;
  status: string;
  attempts: number;
  lastError?: string | null;
  createdAt: string;
  fnbPrinterId?: string | null;
  printerId?: string | null;
  ticket?: {
    id: string;
    table?: { code: string } | null;
    outlet?: { code: string; name: string } | null;
    waiterLabel?: string | null;
  } | null;
  printer?: { name: string } | null;
};

type PrinterOption = { id: string; name: string };

const JOB_TYPES = [
  "KITCHEN_TICKET",
  "BAR_TICKET",
  "KITCHEN_CANCEL",
  "KITCHEN_MOVE",
  "PRECHECK",
  "RECEIPT",
] as const;

export default function PrintQueuePage() {
  const t = useTranslations("printQueue");
  const searchParams = useSearchParams();
  const [jobs, setJobs] = useState<PrintJobRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState<"unprinted" | "all">(
    searchParams.get("tab") === "all" ? "all" : "unprinted",
  );
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [printerFilter, setPrinterFilter] = useState<string>("");
  const [printers, setPrinters] = useState<PrinterOption[]>([]);
  const [canRedirect, setCanRedirect] = useState(false);
  const [redirectJob, setRedirectJob] = useState<PrintJobRow | null>(null);
  const [redirectPrinterId, setRedirectPrinterId] = useState("");
  const [periodDays, setPeriodDays] = useState("1");

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (tab === "unprinted") params.set("unprinted", "1");
    else if (statusFilter) params.set("status", statusFilter);
    if (typeFilter) params.set("type", typeFilter);
    if (printerFilter) params.set("printerId", printerFilter);
    return params.toString();
  }, [printerFilter, statusFilter, tab, typeFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/print-jobs?${buildQuery()}`);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setLoadError(true);
        showApiError(data, t("loadFailed"));
        setLoading(false);
        return;
      }
      setLoadError(false);
      let rows = Array.isArray(data?.jobs) ? (data.jobs as PrintJobRow[]) : [];
      const days = Number(periodDays);
      if (Number.isFinite(days) && days > 0) {
        const cutoff = Date.now() - days * 86_400_000;
        rows = rows.filter((j) => Date.parse(j.createdAt) >= cutoff);
      }
      setJobs(rows);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [buildQuery, periodDays, t]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 20000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    void fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => setCanRedirect(fnbCan(me, PERMISSIONS.SCREEN_SALES)))
      .catch(() => undefined);
    void fetch("/api/print-jobs/outlet-printers")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const rows = Array.isArray(d?.printers) ? (d.printers as PrinterOption[]) : [];
        setPrinters(rows);
      })
      .catch(() => undefined);
  }, []);

  const errorLabel = useCallback(
    (lastError: string | null | undefined) => {
      const key = printJobLastErrorMessageKey(lastError);
      if (!key) return "";
      return t(key as "errorUnknown");
    },
    [t],
  );

  const printerLabel = useCallback(
    (job: PrintJobRow) => {
      if (job.printer?.name) return job.printer.name;
      const id = job.fnbPrinterId ?? job.printerId;
      if (!id) return "—";
      const match = printers.find((p) => p.id === id);
      return match?.name ?? id.slice(-6);
    },
    [printers],
  );

  const statusLabel = (status: string) => {
    if (status === "QUEUED") return t("statusQueued");
    if (status === "PRINTED") return t("statusPrinted");
    if (status === "FAILED") return t("statusFailed");
    return status;
  };

  const typeLabelMap: Record<string, string> = useMemo(
    () => ({
      KITCHEN_TICKET: t("type_KITCHEN_TICKET"),
      BAR_TICKET: t("type_BAR_TICKET"),
      KITCHEN_CANCEL: t("type_KITCHEN_CANCEL"),
      KITCHEN_MOVE: t("type_KITCHEN_MOVE"),
      PRECHECK: t("type_PRECHECK"),
      RECEIPT: t("type_RECEIPT"),
    }),
    [t],
  );

  const typeLabel = (type: string) => typeLabelMap[type] ?? type;

  async function retry(id: string) {
    const res = await fetch(`/api/print-jobs/${id}/retry`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t("retryFailed"));
      return;
    }
    showSuccess(t("retryOk"));
    await load();
  }

  async function copyJob(id: string) {
    const res = await fetch(`/api/print-jobs/${id}/copy`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t("copyFailed"));
      return;
    }
    showSuccess(t("copyOk"));
    await load();
  }

  async function confirmRedirect() {
    if (!redirectJob || !redirectPrinterId) return;
    const res = await fetch(`/api/print-jobs/${redirectJob.id}/redirect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fnbPrinterId: redirectPrinterId }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t("redirectFailed"));
      return;
    }
    showSuccess(t("redirectOk"));
    setRedirectJob(null);
    setRedirectPrinterId("");
    await load();
  }

  const typeOptions = useMemo(
    () => [
      { value: "", label: t("filterTypeAll") },
      ...JOB_TYPES.map((tp) => ({ value: tp, label: typeLabel(tp) })),
    ],
    [t],
  );

  return (
    <div className="space-y-4 p-4">
      <h1 className="text-xl font-semibold text-[#2C3E50]">{t("title")}</h1>
      <p className="text-sm text-[#7F8C8D]">{t("subtitle")}</p>
      <div className="flex flex-wrap gap-2">
        {(["unprinted", "all"] as const).map((tb) => (
          <button
            key={tb}
            type="button"
            className={`rounded border px-3 py-1 text-sm ${tab === tb ? "border-[#2980B9] bg-[#2980B9] text-white" : "border-[#BDC3C7]"}`}
            onClick={() => setTab(tb)}
          >
            {t(tb === "unprinted" ? "tabUnprinted" : "tabAll")}
          </button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("filterPeriod")}
          options={[
            { value: "1", label: t("periodToday") },
            { value: "2", label: t("periodYesterday") },
            { value: "7", label: t("periodWeek") },
          ]}
          value={periodDays}
          onChange={(v) => setPeriodDays(String(v ?? "1"))}
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("filterType")}
          options={typeOptions}
          value={typeFilter}
          onChange={(v) => setTypeFilter(String(v ?? ""))}
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("filterStatus")}
          options={[
            { value: "", label: t("filterStatusAll") },
            { value: "QUEUED", label: t("statusQueued") },
            { value: "FAILED", label: t("statusFailed") },
            { value: "PRINTED", label: t("statusPrinted") },
          ]}
          value={statusFilter}
          onChange={(v) => setStatusFilter(String(v ?? ""))}
          disabled={tab === "unprinted"}
        />
        <CatalogField
          kind="CLOSED_SMALL"
          label={t("filterPrinter")}
          options={[
            { value: "", label: t("filterPrinterAll") },
            ...printers.map((p) => ({ value: p.id, label: p.name })),
          ]}
          value={printerFilter}
          onChange={(v) => setPrinterFilter(String(v ?? ""))}
        />
      </div>
      <button type="button" className={`${PRIMARY_BUTTON_CLASS} max-w-xs`} onClick={() => void load()}>
        {t("refresh")}
      </button>
      {loadError ? (
        <button type="button" className="text-sm text-[#2980B9] underline" onClick={() => void load()}>
          {t("retryLoad")}
        </button>
      ) : null}
      {loading ? (
        <p className="text-sm text-[#7F8C8D]">{t("loading")}</p>
      ) : jobs.length === 0 ? (
        <p className={`${CARD_CLASS} p-4 text-sm text-[#7F8C8D]`}>{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={`${CARD_CLASS} w-full min-w-[960px] text-left text-sm`}>
            <thead>
              <tr className="border-b border-[#EBEDF0] text-xs uppercase text-[#7F8C8D]">
                <th className="p-2">{t("colTime")}</th>
                <th className="p-2">{t("colOutlet")}</th>
                <th className="p-2">{t("colTable")}</th>
                <th className="p-2">{t("colTicket")}</th>
                <th className="p-2">{t("colType")}</th>
                <th className="p-2">{t("colPrinter")}</th>
                <th className="p-2">{t("colStatus")}</th>
                <th className="p-2">{t("colAttempts")}</th>
                <th className="p-2">{t("colError")}</th>
                <th className="p-2">{t("colActions")}</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id} className="border-b border-[#EBEDF0]">
                  <td className="p-2 tabular-nums">{bakuDateTimeDisplay(job.createdAt)}</td>
                  <td className="p-2 text-xs">{job.ticket?.outlet?.code ?? "—"}</td>
                  <td className="p-2">{job.ticket?.table?.code ?? "—"}</td>
                  <td className="p-2 tabular-nums">
                    {job.ticket?.id ? shortTicketRef(job.ticket.id) : "—"}
                  </td>
                  <td className="p-2">{typeLabel(job.type)}</td>
                  <td className="p-2 text-xs">{printerLabel(job)}</td>
                  <td className="p-2">{statusLabel(job.status)}</td>
                  <td className="p-2 tabular-nums">{job.attempts}</td>
                  <td className="p-2 text-xs text-[#C0392B]">{errorLabel(job.lastError)}</td>
                  <td className="p-2 space-x-2 whitespace-nowrap">
                    {job.status === "FAILED" || job.status === "QUEUED" ? (
                      <button
                        type="button"
                        className="text-[#2980B9] underline"
                        onClick={() => void retry(job.id)}
                      >
                        {t("retry")}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="text-[#2980B9] underline"
                      onClick={() => void copyJob(job.id)}
                    >
                      {t("copy")}
                    </button>
                    {canRedirect ? (
                      <button
                        type="button"
                        className="text-[#2980B9] underline"
                        onClick={() => {
                          setRedirectJob(job);
                          setRedirectPrinterId("");
                        }}
                      >
                        {t("redirect")}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ModalShell
        open={redirectJob != null}
        title={t("redirectTitle")}
        onClose={() => setRedirectJob(null)}
      >
        <CatalogField
          kind="ENTITY_REF"
          label={t("redirectPrinter")}
          options={printers.map((p) => ({ value: p.id, label: p.name }))}
          value={redirectPrinterId}
          onChange={(v) => setRedirectPrinterId(String(v ?? ""))}
        />
        <ModalFooter
          onCancel={() => setRedirectJob(null)}
          onSubmit={() => void confirmRedirect()}
          submitLabel={t("redirectConfirm")}
        />
      </ModalShell>
    </div>
  );
}