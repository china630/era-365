"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TH_RIGHT_CLASS,
  DATA_TABLE_TR_CLASS,
  EraListFilterBar,
  EraListWorkspace,
  LIST_PAGE_SHELL_CLASS,
  ListPaginationFooter,
  PageHeader,
  countryLabel,
  showApiError,
} from "@era/satellite-kit/ui";
import { billingPeriodKeyBaku } from "@era/satellite-kit/time";
import {
  compareReportNumber,
  compareReportText,
  reportSortMark,
  sliceReportPage,
  toggleReportSort,
  type ReportSortDir,
} from "@/components/reports/report-list-chrome";

type Row = { code: string; guests: number; nights: number; extras: number };
type SortKey = "country" | "guests" | "nights" | "extras";

export function CountryStayReport({
  origin,
  titleKey,
}: {
  origin: "IN_HOUSE" | "WALK_IN";
  titleKey: "patientCountryReport" | "walkInCountryReport";
}) {
  const t = useTranslations("patientCountryReport");
  const tc = useTranslations("common");
  const nav = useTranslations("nav");
  const locale = useLocale();
  const initial = billingPeriodKeyBaku();
  const [year, setYear] = useState(initial.slice(0, 4));
  const [month, setMonth] = useState(initial.slice(5, 7));
  const [items, setItems] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("guests");
  const [sortDir, setSortDir] = useState<ReportSortDir>("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const load = useCallback(async () => {
    setBusy(true);
    const period = `${year}-${month}`;
    const res = await fetch(
      `/api/reports/patients-by-country?month=${period}&origin=${origin}`,
    );
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      showApiError(data, tc("failed"));
      return;
    }
    const payload = data.data ?? data;
    setItems(Array.isArray(payload.items) ? payload.items : []);
    setPage(1);
  }, [year, month, origin, tc]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
  }, [year, month, pageSize, sortKey, sortDir]);

  const years = useMemo(() => {
    const current = Number(initial.slice(0, 4));
    return Array.from({ length: 6 }, (_, i) => String(current - i));
  }, [initial]);

  const sorted = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => {
      if (sortKey === "country") {
        const an = a.code ? countryLabel(a.code, locale) : "";
        const bn = b.code ? countryLabel(b.code, locale) : "";
        return compareReportText(an, bn, sortDir);
      }
      if (sortKey === "guests") return compareReportNumber(a.guests, b.guests, sortDir);
      if (sortKey === "nights") return compareReportNumber(a.nights, b.nights, sortDir);
      return compareReportNumber(a.extras, b.extras, sortDir);
    });
    return copy;
  }, [items, sortKey, sortDir, locale]);

  const paged = sliceReportPage(sorted, page, pageSize);

  const totals = useMemo(
    () =>
      items.reduce(
        (sum, row) => ({
          guests: sum.guests + row.guests,
          nights: sum.nights + row.nights,
          extras: sum.extras + row.extras,
        }),
        { guests: 0, nights: 0, extras: 0 },
      ),
    [items],
  );

  function onSort(key: SortKey) {
    const next = toggleReportSort(
      sortKey,
      sortDir,
      key,
      key === "country" ? "asc" : "desc",
    );
    setSortKey(next.key);
    setSortDir(next.dir);
  }

  const showNights = origin === "IN_HOUSE";

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader
        title={nav(titleKey)}
        subtitle={t(origin === "WALK_IN" ? "walkInSubtitle" : "subtitle")}
      />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={tc("filterReset")}
            onReset={() => {
              setYear(initial.slice(0, 4));
              setMonth(initial.slice(5, 7));
            }}
          >
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("year")}
              value={year}
              onChange={(v) => setYear(String(v ?? year))}
              options={years.map((y) => ({ value: y, label: y }))}
              emptyLabel={null}
            />
            <CatalogField
              kind="CLOSED_SMALL"
              label={t("month")}
              value={month}
              onChange={(v) => setMonth(String(v ?? month))}
              options={Array.from({ length: 12 }, (_, i) => {
                const value = String(i + 1).padStart(2, "0");
                const label = new Intl.DateTimeFormat(locale, {
                  month: "long",
                  timeZone: "UTC",
                }).format(new Date(Date.UTC(2026, i, 1)));
                return { value, label };
              })}
              emptyLabel={null}
            />
          </EraListFilterBar>
        }
        table={
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>
                  <button type="button" onClick={() => onSort("country")}>
                    {t("colCountry")}
                    {reportSortMark(sortKey, "country", sortDir)}
                  </button>
                </th>
                <th className={DATA_TABLE_TH_RIGHT_CLASS}>
                  <button type="button" onClick={() => onSort("guests")}>
                    {t("colGuests")}
                    {reportSortMark(sortKey, "guests", sortDir)}
                  </button>
                </th>
                {showNights ? (
                  <th className={DATA_TABLE_TH_RIGHT_CLASS}>
                    <button type="button" onClick={() => onSort("nights")}>
                      {t("colNights")}
                      {reportSortMark(sortKey, "nights", sortDir)}
                    </button>
                  </th>
                ) : null}
                <th className={DATA_TABLE_TH_RIGHT_CLASS}>
                  <button type="button" onClick={() => onSort("extras")}>
                    {t("colExtras")}
                    {reportSortMark(sortKey, "extras", sortDir)}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.length === 0 ? (
                <tr className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS} colSpan={showNights ? 4 : 3}>
                    {t("empty")}
                  </td>
                </tr>
              ) : (
                paged.map((row) => (
                  <tr key={row.code || "unknown"} className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS}>
                      {row.code ? countryLabel(row.code, locale) : "—"}
                    </td>
                    <td className={`${DATA_TABLE_TD_CLASS} text-right`}>{row.guests}</td>
                    {showNights ? (
                      <td className={`${DATA_TABLE_TD_CLASS} text-right`}>{row.nights}</td>
                    ) : null}
                    <td className={`${DATA_TABLE_TD_CLASS} text-right`}>
                      {row.extras.toFixed(2)} AZN
                    </td>
                  </tr>
                ))
              )}
              <tr className={DATA_TABLE_TR_CLASS}>
                <td className={`${DATA_TABLE_TD_CLASS} font-semibold`}>{t("totalRow")}</td>
                <td className={`${DATA_TABLE_TD_CLASS} text-right font-semibold`}>
                  {totals.guests}
                </td>
                {showNights ? (
                  <td className={`${DATA_TABLE_TD_CLASS} text-right font-semibold`}>
                    {totals.nights}
                  </td>
                ) : null}
                <td className={`${DATA_TABLE_TD_CLASS} text-right font-semibold`}>
                  {totals.extras.toFixed(2)} AZN
                </td>
              </tr>
            </tbody>
          </table>
        }
        footer={
          <ListPaginationFooter
            page={page}
            pageSize={pageSize}
            total={sorted.length}
            loading={busy}
            onPageChange={setPage}
            onPageSizeChange={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            labels={{
              rowsPerPage: tc("rowsPerPage"),
              pageOf: tc("pageOf"),
              prev: tc("prev"),
              next: tc("next"),
            }}
          />
        }
      />
    </div>
  );
}
