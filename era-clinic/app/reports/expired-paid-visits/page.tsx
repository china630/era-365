"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  DatePicker,
  EraListFilterBar,
  EraListWorkspace,
  Field,
  LIST_PAGE_SHELL_CLASS,
  PageHeader,
  TEXT_MUTED_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { bakuDateDisplay, defaultReportRangeBaku } from "@/lib/baku-day";

type Row = {
  id: string;
  patientName: string;
  doctorName: string;
  serviceCode: string;
  amountNet: number;
  paidAt: string;
  expiredAtYmd: string;
  status: string;
  notes: string;
};

export default function ExpiredPaidVisitsPage() {
  const t = useTranslations("expiredPaidVisits");
  const tc = useTranslations("common");
  const initial = defaultReportRangeBaku();
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setBusy(true);
    const qs = new URLSearchParams({ from, to, q });
    void fetch(`/api/reports/expired-paid-visits?${qs}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          showApiError(body, tc("failed"));
          return;
        }
        setItems(Array.isArray(body.items) ? body.items : []);
      })
      .finally(() => setBusy(false));
  }, [from, to, q, tc]);

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader title={t("title")} />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc("filterReset")}
            onReset={() => {
              const range = defaultReportRangeBaku();
              setFrom(range.from);
              setTo(range.to);
              setQ("");
            }}
          >
            <DatePicker
              label={t("from")}
              value={from}
              onChange={setFrom}
              placeholder={tc("datePlaceholder")}
              openCalendarLabel={tc("openCalendar")}
            />
            <DatePicker
              label={t("to")}
              value={to}
              onChange={setTo}
              placeholder={tc("datePlaceholder")}
              openCalendarLabel={tc("openCalendar")}
            />
            <Field
              preset="longText"
              label={t("search")}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </EraListFilterBar>
        }
        table={
        <table className={DATA_TABLE_CLASS}>
          <thead>
            <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colPatient")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colDoctor")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colService")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colAmount")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colPaidAt")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colExpiredAt")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("colStatus")}</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className={`${DATA_TABLE_TD_CLASS} ${TEXT_MUTED_CLASS}`}>
                  {busy ? tc("loading") : t("empty")}
                </td>
              </tr>
            ) : (
              items.map((row) => (
                <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS}>{row.patientName}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.doctorName}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.serviceCode}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{row.amountNet.toFixed(2)}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{bakuDateDisplay(row.paidAt.slice(0, 10))}</td>
                  <td className={DATA_TABLE_TD_CLASS}>{bakuDateDisplay(row.expiredAtYmd)}</td>
                  <td className={DATA_TABLE_TD_CLASS}>
                    {row.status} · {row.notes}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        }
      />
    </div>
  );
}
