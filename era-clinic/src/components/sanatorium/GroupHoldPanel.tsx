"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  CARD_CONTAINER_CLASS,
  DatePicker,
  Field,
  FieldSelect,
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  TEXT_MUTED_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";

export type GroupHoldListRow = {
  id: string;
  name?: string;
  groupCode: string;
  dateFrom: string;
  dateTo: string;
  scope: "ALL_PROCEDURES" | "PROCEDURE_TYPES" | "RESOURCES";
  mode: "FULL_BLOCK" | "RESERVE_N";
  reserveCount: number;
  windows: Array<{ startMinute: number; endMinute: number }>;
  procedureTypeIds: string[];
  status?: "DRAFT" | "ACTIVE" | "RELEASED";
};

type ConflictRow = { label: string };

function holdCaption(hold: GroupHoldListRow): string {
  const name = hold.name?.trim();
  const span = `${hold.dateFrom}–${hold.dateTo}`;
  return name ? `${name} · ${hold.groupCode} · ${span}` : `${hold.groupCode} · ${span}`;
}

export function GroupHoldPanel() {
  const t = useTranslations("sanatoriumResources");
  const tc = useTranslations("common");
  const [holds, setHolds] = useState<GroupHoldListRow[]>([]);
  const [listReady, setListReady] = useState(false);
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
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const [conflictCaption, setConflictCaption] = useState("");
  const [conflictRows, setConflictRows] = useState<ConflictRow[]>([]);

  const loadHolds = useCallback(async () => {
    const res = await fetch("/api/group-holds");
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(body, t("groupHoldFailed"));
      setHolds([]);
      setListReady(true);
      return;
    }
    setHolds((body.holds ?? []) as GroupHoldListRow[]);
    setListReady(true);
  }, [t]);

  useEffect(() => {
    void loadHolds();
  }, [loadHolds]);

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
      await loadHolds();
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
    await loadHolds();
  }

  async function conflicts(hold: GroupHoldListRow) {
    const res = await fetch(`/api/group-holds/${hold.id}/conflicts`);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(body, t("groupHoldFailed"));
      return;
    }
    const rows = (body.conflicts ?? []) as ConflictRow[];
    setConflictCaption(holdCaption(hold));
    setConflictRows(rows.filter((row) => row.label));
    setConflictsOpen(true);
  }

  return (
    <section className={`${CARD_CONTAINER_CLASS} space-y-3 p-4`}>
      <h2 className="text-base font-semibold">{t("groupHoldTitle")}</h2>
      <p className={`text-xs ${TEXT_MUTED_CLASS}`}>{t("groupHoldHint")}</p>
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
      {!listReady ? (
        <p className={`text-xs ${TEXT_MUTED_CLASS}`}>{tc("loading")}</p>
      ) : holds.length === 0 ? (
        <p className={`text-xs ${TEXT_MUTED_CLASS}`}>{t("groupHoldNone")}</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {holds.map((hold) => (
            <li key={hold.id} className="flex flex-wrap items-center gap-2">
              <span>{holdCaption(hold)}</span>
              <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void conflicts(hold)}>
                {t("groupHoldConflicts")}
              </button>
              <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void release(hold.id)}>
                {t("groupHoldRelease")}
              </button>
            </li>
          ))}
        </ul>
      )}
      <ModalShell
        open={conflictsOpen}
        title={t("groupHoldConflictsTitle")}
        subtitle={conflictCaption}
        onClose={() => setConflictsOpen(false)}
        closeLabel={tc("close")}
      >
        {conflictRows.length === 0 ? (
          <p className={`text-sm ${TEXT_MUTED_CLASS}`}>{t("groupHoldConflictsEmpty")}</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {conflictRows.map((row, index) => (
              <li key={`${index}:${row.label}`}>{row.label}</li>
            ))}
          </ul>
        )}
      </ModalShell>
    </section>
  );
}
