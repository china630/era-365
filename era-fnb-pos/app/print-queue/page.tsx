"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { CARD_CLASS } from "@/lib/design-system";
import { PRIMARY_BUTTON_CLASS, showApiError, showSuccess } from "@era/satellite-kit/ui";

type PrintJobRow = {
  id: string;
  type: string;
  status: string;
  attempts: number;
  lastError?: string | null;
  createdAt: string;
  ticket?: {
    table?: { code: string } | null;
    outlet?: { code: string; name: string } | null;
    waiterLabel?: string | null;
  } | null;
};

export default function PrintQueuePage() {
  const t = useTranslations("printQueue");
  const [jobs, setJobs] = useState<PrintJobRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/print-jobs?unprinted=1");
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      showApiError(data, t("loadFailed"));
      setLoading(false);
      return;
    }
    setJobs(Array.isArray(data?.jobs) ? data.jobs : []);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 20000);
    return () => clearInterval(timer);
  }, [load]);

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

  return (
    <div className="space-y-4 p-4">
      <h1 className="text-xl font-semibold text-[#2C3E50]">{t("title")}</h1>
      <p className="text-sm text-[#7F8C8D]">{t("subtitle")}</p>
      <button type="button" className={`${PRIMARY_BUTTON_CLASS} max-w-xs`} onClick={() => void load()}>
        {t("refresh")}
      </button>
      {loading ? (
        <p className="text-sm text-[#7F8C8D]">…</p>
      ) : jobs.length === 0 ? (
        <p className={`${CARD_CLASS} p-4 text-sm text-[#7F8C8D]`}>{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={`${CARD_CLASS} w-full min-w-[720px] text-left text-sm`}>
            <thead>
              <tr className="border-b border-[#EBEDF0] text-xs uppercase text-[#7F8C8D]">
                <th className="p-2">{t("colTime")}</th>
                <th className="p-2">{t("colTable")}</th>
                <th className="p-2">{t("colType")}</th>
                <th className="p-2">{t("colStatus")}</th>
                <th className="p-2">{t("colError")}</th>
                <th className="p-2">{t("colActions")}</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id} className="border-b border-[#EBEDF0]">
                  <td className="p-2 tabular-nums">{new Date(job.createdAt).toLocaleString()}</td>
                  <td className="p-2">{job.ticket?.table?.code ?? "—"}</td>
                  <td className="p-2">{job.type}</td>
                  <td className="p-2">{job.status}</td>
                  <td className="p-2 text-xs text-[#C0392B]">{job.lastError ?? ""}</td>
                  <td className="p-2">
                    {job.status === "FAILED" || job.status === "QUEUED" ? (
                      <button
                        type="button"
                        className="text-[#2980B9] underline"
                        onClick={() => void retry(job.id)}
                      >
                        {t("retry")}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}