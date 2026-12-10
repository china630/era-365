"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS, TEXT_MUTED_CLASS, showApiError, showSuccess } from "@era/satellite-kit/ui";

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
        <label className="text-[12px]">
          {t("groupHoldName")}
          <input className="mt-1 w-full rounded border px-2 py-1" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="text-[12px]">
          {t("groupHoldReason")}
          <input className="mt-1 w-full rounded border px-2 py-1" value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <label className="text-[12px]">
          {t("groupHoldCode")}
          <input className="mt-1 w-full rounded border px-2 py-1" value={groupCode} onChange={(e) => setGroupCode(e.target.value)} />
        </label>
        <label className="text-[12px]">
          {t("groupHoldMode")}
          <select className="mt-1 w-full rounded border px-2 py-1" value={mode} onChange={(e) => setMode(e.target.value as GroupHoldListRow["mode"])}>
            <option value="FULL_BLOCK">{t("groupHoldModeBlock")}</option>
            <option value="RESERVE_N">{t("groupHoldModeReserve")}</option>
          </select>
        </label>
        <label className="text-[12px]">
          {t("groupHoldFrom")}
          <input className="mt-1 w-full rounded border px-2 py-1" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} placeholder="YYYY-MM-DD" />
        </label>
        <label className="text-[12px]">
          {t("groupHoldTo")}
          <input className="mt-1 w-full rounded border px-2 py-1" value={dateTo} onChange={(e) => setDateTo(e.target.value)} placeholder="YYYY-MM-DD" />
        </label>
        <label className="text-[12px]">
          {t("groupHoldStart")}
          <input className="mt-1 w-full rounded border px-2 py-1" type="number" value={startMinute} onChange={(e) => setStartMinute(Number(e.target.value))} />
        </label>
        <label className="text-[12px]">
          {t("groupHoldEnd")}
          <input className="mt-1 w-full rounded border px-2 py-1" type="number" value={endMinute} onChange={(e) => setEndMinute(Number(e.target.value))} />
        </label>
        <label className="text-[12px]">
          {t("groupHoldScope")}
          <select className="mt-1 w-full rounded border px-2 py-1" value={scope} onChange={(e) => setScope(e.target.value as GroupHoldListRow["scope"])}>
            <option value="ALL_PROCEDURES">{t("groupHoldScopeAll")}</option>
            <option value="PROCEDURE_TYPES">{t("groupHoldScopeTypes")}</option>
            <option value="RESOURCES">{t("groupHoldScopeResources")}</option>
          </select>
        </label>
        {mode === "RESERVE_N" ? (
          <label className="text-[12px]">
            {t("groupHoldReserve")}
            <input className="mt-1 w-full rounded border px-2 py-1" type="number" value={reserveCount} onChange={(e) => setReserveCount(Number(e.target.value))} />
          </label>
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
