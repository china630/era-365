"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  DatePicker,
  Field,
  FieldSelect,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";

export type GroupHoldListRow = {
  id: string;
  name: string;
  groupCode: string;
  dateFrom: string;
  dateTo: string;
  scope: "ALL_PROCEDURES" | "PROCEDURE_TYPES" | "RESOURCES";
  mode: "FULL_BLOCK" | "RESERVE_N";
  reserveCount: number;
  windows: Array<{ startMinute: number; endMinute: number }>;
  procedureTypeIds: string[];
};

export function GroupHoldPanel({
  holds,
  onChanged,
}: {
  holds: GroupHoldListRow[];
  onChanged: () => void;
}) {
  const t = useTranslations("sanatoriumResources");
  const tc = useTranslations("common");
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [groupCode, setGroupCode] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [startMinute, setStartMinute] = useState(540);
  const [endMinute, setEndMinute] = useState(720);
  const [scope, setScope] = useState<GroupHoldListRow["scope"]>("ALL_PROCEDURES");
  const [mode, setMode] = useState<GroupHoldListRow["mode"]>("FULL_BLOCK");
  const [reserveCount, setReserveCount] = useState(4);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      const res = await fetch("/api/group-holds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          reason,
          groupCode,
          dateFrom,
          dateTo,
          windows: [{ startMinute, endMinute }],
          scope,
          mode,
          reserveCount: mode === "RESERVE_N" ? reserveCount : null,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(body, t("groupHoldFailed"));
        return;
      }
      showSuccess(t("groupHoldSaved"));
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function release(id: string) {
    const res = await fetch(`/api/group-holds/${id}/release`, { method: "POST" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(body, t("groupHoldFailed"));
      return;
    }
    showSuccess(t("groupHoldReleased"));
    onChanged();
  }

  async function conflicts(id: string) {
    const res = await fetch(`/api/group-holds/${id}/conflicts`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(body, t("groupHoldFailed"));
      return;
    }
    const rows = (body.conflicts ?? []) as Array<{ label: string }>;
    window.alert(
      rows.length === 0 ? t("groupHoldNone") : rows.map((row) => row.label).join("\n"),
    );
  }

  return (
    <section className="space-y-3 rounded border border-[#D5DADF] p-3">
      <h2 className="text-[15px] font-semibold">{t("groupHoldTitle")}</h2>
      <p className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{t("groupHoldHint")}</p>
      <div className="grid gap-2 md:grid-cols-4">
        <Field
          label={t("groupHoldName")}
          preset="shortText"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Field
          label={t("groupHoldReason")}
          preset="longText"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <Field
          label={t("groupHoldCode")}
          preset="code"
          value={groupCode}
          onChange={(e) => setGroupCode(e.target.value)}
        />
        <FieldSelect
          label={t("groupHoldMode")}
          preset="select"
          value={mode}
          onChange={(e) => setMode(e.target.value as GroupHoldListRow["mode"])}
        >
          <option value="FULL_BLOCK">{t("groupHoldModeBlock")}</option>
          <option value="RESERVE_N">{t("groupHoldModeReserve")}</option>
        </FieldSelect>
        <DatePicker
          label={t("groupHoldFrom")}
          value={dateFrom}
          onChange={setDateFrom}
          placeholder={tc("datePlaceholder")}
          openCalendarLabel={tc("openCalendar")}
          fluid
        />
        <DatePicker
          label={t("groupHoldTo")}
          value={dateTo}
          onChange={setDateTo}
          placeholder={tc("datePlaceholder")}
          openCalendarLabel={tc("openCalendar")}
          fluid
        />
        <Field
          label={t("groupHoldStart")}
          preset="time"
          type="number"
          value={startMinute}
          onChange={(e) => setStartMinute(Number(e.target.value))}
        />
        <Field
          label={t("groupHoldEnd")}
          preset="time"
          type="number"
          value={endMinute}
          onChange={(e) => setEndMinute(Number(e.target.value))}
        />
        <FieldSelect
          label={t("groupHoldScope")}
          preset="select"
          value={scope}
          onChange={(e) => setScope(e.target.value as GroupHoldListRow["scope"])}
        >
          <option value="ALL_PROCEDURES">{t("groupHoldScopeAll")}</option>
          <option value="PROCEDURE_TYPES">{t("groupHoldScopeTypes")}</option>
          <option value="RESOURCES">{t("groupHoldScopeResources")}</option>
        </FieldSelect>
        {mode === "RESERVE_N" ? (
          <Field
            label={t("groupHoldReserve")}
            preset="count"
            type="number"
            value={reserveCount}
            onChange={(e) => setReserveCount(Number(e.target.value))}
          />
        ) : null}
      </div>
      <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy} onClick={() => void save()}>
        {t("groupHoldSave")}
      </button>
      {holds.length === 0 ? (
        <p className={`text-[12px] ${TEXT_MUTED_CLASS}`}>{t("groupHoldNone")}</p>
      ) : (
        <ul className="space-y-1 text-[13px]">
          {holds.map((hold) => (
            <li key={hold.id} className="flex flex-wrap items-center gap-2">
              <span>
                {hold.name} · {hold.groupCode} · {hold.dateFrom}–{hold.dateTo}
              </span>
              <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void conflicts(hold.id)}>
                {t("groupHoldConflicts")}
              </button>
              <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void release(hold.id)}>
                {t("groupHoldRelease")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
