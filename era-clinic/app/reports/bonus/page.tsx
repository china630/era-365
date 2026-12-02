"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CatalogField,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  DatePicker,
  EraListFilterBar,
  EraListWorkspace,
  LIST_PAGE_SHELL_CLASS,
  ListPaginationFooter,
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  PageHeader,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { defaultReportRangeBaku } from "@/lib/baku-day";
import type { BonusSchedule } from "@/domain/reports/bonus-schedule";
import { BONUS_CATEGORIES } from "@/domain/reports/bonus-schedule";
import {
  compareReportNumber,
  compareReportText,
  reportSortMark,
  sliceReportPage,
  toggleReportSort,
  type ReportSortDir,
} from "@/components/reports/report-list-chrome";

type Person = { id: string; fullName: string; staffKind: string };
type MonthLine = {
  practitionerId: string;
  name: string;
  turnover: number;
  bonus: number;
  shareOfTotal: number;
};
type Month = {
  lines: MonthLine[];
  fundTurnover: number;
  fundBonus: number;
  fundShare: number;
  total: number;
};

type SortKey = "share" | "name" | "turnover" | "bonus";

function withDoctors(schedule: BonusSchedule): BonusSchedule {
  const extra = [schedule.labPractitionerId, schedule.usPractitionerId].filter(
    (id): id is string => Boolean(id) && !schedule.memberIds.includes(id as string),
  );
  if (extra.length === 0) return schedule;
  return {
    ...schedule,
    memberIds: [...schedule.memberIds, ...extra],
    coefficients: {
      ...schedule.coefficients,
      ...Object.fromEntries(extra.map((id) => [id, schedule.coefficients[id] ?? 100])),
    },
  };
}

export default function BonusReportPage() {
  const t = useTranslations("bonusReport");
  const tc = useTranslations("nav");
  const common = useTranslations("common");
  const initialRange = defaultReportRangeBaku();
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [schedule, setSchedule] = useState<BonusSchedule | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [month, setMonth] = useState<Month | null>(null);
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState<BonusSchedule | null>(null);
  const [pickId, setPickId] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>("share");
  const [sortDir, setSortDir] = useState<ReportSortDir>("desc");

  async function load(nextFrom = from, nextTo = to) {
    setBusy(true);
    const res = await fetch(`/api/reports/bonus?from=${nextFrom}&to=${nextTo}`);
    const body = await res.json();
    setBusy(false);
    if (!res.ok) {
      showApiError(body, t("loadFailed"));
      return;
    }
    const data = body.data ?? body;
    setSchedule(withDoctors(data.schedule));
    setPeople(data.people ?? []);
    setMonth(data.month);
    setPage(1);
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  useEffect(() => {
    setPage(1);
  }, [pageSize, sortKey, sortDir]);

  function openSettings() {
    if (!schedule) return;
    setDraft(withDoctors(structuredClone(schedule)));
    setPickId("");
    setSettingsOpen(true);
  }

  function closeSettings() {
    setSettingsOpen(false);
    setDraft(null);
    setPickId("");
  }

  async function save() {
    if (!draft) return;
    const res = await fetch("/api/reports/bonus", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(withDoctors(draft)),
    });
    const body = await res.json();
    if (!res.ok) {
      showApiError(body, t("save"));
      return;
    }
    showSuccess(t("saved"));
    closeSettings();
    await load();
  }

  function addMember() {
    if (!draft || !pickId || draft.memberIds.includes(pickId)) return;
    setDraft({
      ...draft,
      memberIds: [...draft.memberIds, pickId],
      coefficients: { ...draft.coefficients, [pickId]: draft.coefficients[pickId] ?? 100 },
    });
    setPickId("");
  }

  function removeMember(id: string) {
    if (!draft) return;
    const coefficients = { ...draft.coefficients };
    delete coefficients[id];
    setDraft({
      ...draft,
      memberIds: draft.memberIds.filter((row) => row !== id),
      coefficients,
      labPractitionerId: draft.labPractitionerId === id ? null : draft.labPractitionerId,
      usPractitionerId: draft.usPractitionerId === id ? null : draft.usPractitionerId,
    });
  }

  const sortedLines = useMemo(() => {
    const lines = month?.lines ?? [];
    const copy = [...lines];
    copy.sort((a, b) => {
      if (sortKey === "name") return compareReportText(a.name, b.name, sortDir);
      if (sortKey === "turnover") return compareReportNumber(a.turnover, b.turnover, sortDir);
      if (sortKey === "bonus") return compareReportNumber(a.bonus, b.bonus, sortDir);
      return compareReportNumber(a.shareOfTotal, b.shareOfTotal, sortDir);
    });
    return copy;
  }, [month?.lines, sortKey, sortDir]);

  const paged = sliceReportPage(sortedLines, page, pageSize);

  function onSort(key: SortKey) {
    const next = toggleReportSort(sortKey, sortDir, key, key === "name" ? "asc" : "desc");
    setSortKey(next.key);
    setSortDir(next.dir);
  }

  const nameById = new Map(people.map((p) => [p.id, p.fullName]));
  const staffOptions = people.map((p) => ({ value: p.id, label: p.fullName }));
  const sheet = draft ?? schedule;
  const available = sheet
    ? staffOptions.filter((p) => !sheet.memberIds.includes(p.value))
    : staffOptions;

  return (
    <div className={LIST_PAGE_SHELL_CLASS}>
      <PageHeader
        title={tc("bonusReport")}
        subtitle={t("subtitle")}
        actions={
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={openSettings}>
            {t("settings")}
          </button>
        }
      />
      <EraListWorkspace
        filter={
          <EraListFilterBar
            resetLabel={common("filterReset")}
            onReset={() => {
              const next = defaultReportRangeBaku();
              setFrom(next.from);
              setTo(next.to);
            }}
          >
            <DatePicker
              label={t("from")}
              value={from}
              onChange={setFrom}
              placeholder={common("datePlaceholder")}
              openCalendarLabel={common("openCalendar")}
            />
            <DatePicker
              label={t("to")}
              value={to}
              onChange={setTo}
              placeholder={common("datePlaceholder")}
              openCalendarLabel={common("openCalendar")}
            />
          </EraListFilterBar>
        }
        toolbar={
          !schedule ? (
            <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{common("loading")}</p>
          ) : month && month.lines.length === 0 ? (
            <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{t("emptyRoster")}</p>
          ) : null
        }
        table={
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                {(
                  [
                    ["share", t("shareOfTotal")],
                    ["name", t("name")],
                    ["turnover", t("turnover")],
                    ["bonus", t("bonus")],
                  ] as const
                ).map(([key, label]) => (
                  <th key={key} className={DATA_TABLE_TH_LEFT_CLASS}>
                    <button type="button" onClick={() => onSort(key)}>
                      {label}
                      {reportSortMark(sortKey, key, sortDir)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!month || sortedLines.length === 0 ? (
                <tr className={DATA_TABLE_TR_CLASS}>
                  <td className={DATA_TABLE_TD_CLASS} colSpan={4}>
                    {busy ? common("loading") : t("empty")}
                  </td>
                </tr>
              ) : (
                <>
                  {paged.map((line) => (
                    <tr key={line.practitionerId} className={DATA_TABLE_TR_CLASS}>
                      <td className={DATA_TABLE_TD_CLASS}>{line.shareOfTotal}</td>
                      <td className={DATA_TABLE_TD_CLASS}>{line.name}</td>
                      <td className={DATA_TABLE_TD_CLASS}>{line.turnover}</td>
                      <td className={DATA_TABLE_TD_CLASS}>{line.bonus}</td>
                    </tr>
                  ))}
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS}>{month.fundShare}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{t("fundRow")}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{month.fundTurnover}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{month.fundBonus}</td>
                  </tr>
                  <tr className={DATA_TABLE_TR_CLASS}>
                    <td className={DATA_TABLE_TD_CLASS} />
                    <td className={`${DATA_TABLE_TD_CLASS} font-semibold`}>{t("total")}</td>
                    <td className={DATA_TABLE_TD_CLASS} />
                    <td className={`${DATA_TABLE_TD_CLASS} font-semibold`}>{month.total}</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        }
        footer={
          <ListPaginationFooter
            page={page}
            pageSize={pageSize}
            total={sortedLines.length}
            loading={busy}
            onPageChange={setPage}
            onPageSizeChange={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            labels={{
              rowsPerPage: common("rowsPerPage"),
              pageOf: common("pageOf"),
              prev: common("prev"),
              next: common("next"),
            }}
          />
        }
      />

      <ModalShell open={settingsOpen && draft != null} title={t("settings")} onClose={closeSettings}>
        {draft ? (
          <>
            <div className="grid gap-3 md:grid-cols-3 text-sm">
              <label>
                {t("vat")}
                <input
                  className="mt-1 w-full rounded border px-2 py-1"
                  type="number"
                  value={draft.vatPercent}
                  onChange={(e) => setDraft({ ...draft, vatPercent: Number(e.target.value) })}
                />
              </label>
              <label>
                {t("profit")}
                <input
                  className="mt-1 w-full rounded border px-2 py-1"
                  type="number"
                  value={draft.profitTaxPercent}
                  onChange={(e) =>
                    setDraft({ ...draft, profitTaxPercent: Number(e.target.value) })
                  }
                />
              </label>
              <label>
                {t("fund")}
                <input
                  className="mt-1 w-full rounded border px-2 py-1"
                  type="number"
                  value={draft.fundPercent}
                  onChange={(e) => setDraft({ ...draft, fundPercent: Number(e.target.value) })}
                />
              </label>
              <CatalogField
                kind="SEARCHABLE"
                label={t("labDoctor")}
                value={draft.labPractitionerId ?? ""}
                options={[{ value: "", label: t("none") }, ...staffOptions]}
                onChange={(value) =>
                  setDraft(withDoctors({ ...draft, labPractitionerId: String(value) || null }))
                }
              />
              <CatalogField
                kind="SEARCHABLE"
                label={t("usDoctor")}
                value={draft.usPractitionerId ?? ""}
                options={[{ value: "", label: t("none") }, ...staffOptions]}
                onChange={(value) =>
                  setDraft(withDoctors({ ...draft, usPractitionerId: String(value) || null }))
                }
              />
            </div>
            <div className="mt-4 flex flex-wrap items-end gap-2 text-sm">
              <div className="min-w-64 flex-1">
                <CatalogField
                  kind="SEARCHABLE"
                  label={t("addMember")}
                  value={pickId}
                  options={[{ value: "", label: t("none") }, ...available]}
                  onChange={(value) => setPickId(String(value ?? ""))}
                />
              </div>
              <button
                type="button"
                className={SECONDARY_BUTTON_CLASS}
                disabled={!pickId}
                onClick={addMember}
              >
                {t("add")}
              </button>
            </div>
            <table className="mt-3 w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="border px-2 py-1 text-left">{t("name")}</th>
                  <th className="border px-2 py-1">{t("coef")}</th>
                  <th className="border px-2 py-1" />
                </tr>
              </thead>
              <tbody>
                {draft.memberIds.map((id) => (
                  <tr key={id}>
                    <td className="border px-2 py-1">{nameById.get(id) ?? id}</td>
                    <td className="border px-2 py-1">
                      <input
                        className="w-20 rounded border px-1"
                        type="number"
                        value={draft.coefficients[id] ?? 100}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            coefficients: {
                              ...draft.coefficients,
                              [id]: Number(e.target.value),
                            },
                          })
                        }
                      />
                    </td>
                    <td className="border px-2 py-1">
                      <button type="button" className="text-[#1F4E79]" onClick={() => removeMember(id)}>
                        {t("remove")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 grid gap-4 md:grid-cols-2 text-sm">
              {(["walkIn", "inHouse"] as const).map((group) => (
                <table key={group} className="w-full border-collapse">
                  <caption className="mb-1 text-left">
                    {group === "walkIn" ? t("walkIn") : t("inHouse")}
                  </caption>
                  <thead>
                    <tr>
                      <th className="border px-1" />
                      <th className="border px-1">{t("refer")}</th>
                      <th className="border px-1">{t("perform")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {BONUS_CATEGORIES.map((key) => (
                      <tr key={key}>
                        <td className="border px-1">{t(key)}</td>
                        {(["refer", "perform"] as const).map((side) => (
                          <td key={side} className="border px-1">
                            <input
                              className="w-16 rounded border px-1"
                              type="number"
                              value={draft[group][key][side]}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  [group]: {
                                    ...draft[group],
                                    [key]: {
                                      ...draft[group][key],
                                      [side]: Number(e.target.value),
                                    },
                                  },
                                })
                              }
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
            </div>
            <button type="button" className={`${PRIMARY_BUTTON_CLASS} mt-4`} onClick={() => void save()}>
              {t("save")}
            </button>
          </>
        ) : null}
      </ModalShell>
    </div>
  );
}
