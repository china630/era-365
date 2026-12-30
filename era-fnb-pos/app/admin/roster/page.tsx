"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_SHELL_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  ModalShell,
  PageHeader,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { useAccessCardWedge } from "@/components/access-card/useAccessCardWedge";

type RosterRow = {
  id: string;
  staffCode: string;
  fullName: string;
  pinRole: string;
  outletId: string | null;
  hasAccessCard: boolean;
  accessCardLast4: string | null;
};

export default function StaffRosterPage() {
  const t = useTranslations("roster");
  const tc = useTranslations("common");
  const [rows, setRows] = useState<RosterRow[]>([]);
  const [error, setError] = useState("");
  const [bindId, setBindId] = useState<string | null>(null);
  const [outletsStaffId, setOutletsStaffId] = useState<string | null>(null);
  const [outletChoices, setOutletChoices] = useState<
    { id: string; name: string; active?: boolean }[]
  >([]);
  const [outletSearch, setOutletSearch] = useState("");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [selectedOutletIds, setSelectedOutletIds] = useState<string[]>([]);
  const [primaryOutletId, setPrimaryOutletId] = useState<string | null>(null);
  const [fnbOnlyAssignments, setFnbOnlyAssignments] = useState<
    Array<{ code: string; name: string }>
  >([]);
  const [busy, setBusy] = useState(false);
  const [capture, setCapture] = useState("");

  const load = useCallback(() => {
    return fetch("/api/labor/roster")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))))
      .then((data) => {
        setRows(Array.isArray(data?.roster) ? data.roster : []);
        setError("");
      })
      .catch(() => setError(t("loadFailed")));
  }, [t]);

  useEffect(() => {
    void load();
    void fetch("/api/labor/staff-outlets/sync-status")
      .then((r) => (r.ok ? r.json() : null))
      .then((s: { lastError?: string | null } | null) =>
        setSyncError(s?.lastError?.trim() || null),
      )
      .catch(() => undefined);
  }, [load]);

  async function bindCard(payload: string) {
    if (!bindId) return;
    setBusy(true);
    setCapture(t("captured"));
    try {
      const res = await fetch(`/api/labor/roster/${bindId}/access-card`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ card: payload }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        const message =
          body?.error === "CARD_DUPLICATE"
            ? t("duplicate")
            : body?.error === "CARD_INVALID"
              ? t("invalidCard")
              : t("bindFailed");
        showApiError(body, message);
        setCapture("");
        return;
      }
      setBindId(null);
      setCapture("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  useAccessCardWedge({
    enabled: Boolean(bindId),
    mode: "always",
    onCard: (payload) => {
      void bindCard(payload);
    },
  });

  async function openOutlets(staffId: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/labor/roster/${staffId}/outlets`);
      const body = (await res.json().catch(() => null)) as {
        outlets?: { id: string; name: string; active?: boolean }[];
        assignedOutletIds?: string[];
        primaryOutletId?: string | null;
        fnbOnlyAssignments?: Array<{ code: string; name: string }>;
      } | null;
      if (!res.ok || !body) {
        showApiError(body, t("outletsSaveFailed"));
        return;
      }
      setOutletChoices(Array.isArray(body.outlets) ? body.outlets : []);
      setSelectedOutletIds(Array.isArray(body.assignedOutletIds) ? body.assignedOutletIds : []);
      setPrimaryOutletId(body.primaryOutletId?.trim() || null);
      setFnbOnlyAssignments(
        Array.isArray(body.fnbOnlyAssignments)
          ? body.fnbOnlyAssignments.map((r) => ({ code: r.code, name: r.name }))
          : [],
      );
      setOutletSearch("");
      setOutletsStaffId(staffId);
    } finally {
      setBusy(false);
    }
  }

  async function saveOutlets() {
    if (!outletsStaffId || selectedOutletIds.length === 0) return;
    setBusy(true);
    try {
      const primary = primaryOutletId && selectedOutletIds.includes(primaryOutletId)
        ? primaryOutletId
        : selectedOutletIds[0];
      const res = await fetch(`/api/labor/roster/${outletsStaffId}/outlets`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outletIds: selectedOutletIds, primaryOutletId: primary }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        showApiError(body, t("outletsSaveFailed"));
        return;
      }
      setOutletsStaffId(null);
      setCapture(t("outletsSaved"));
      window.setTimeout(() => setCapture(""), 2500);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/labor/roster/${id}/access-card`, { method: "DELETE" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        showApiError(body, t("revokeFailed"));
        return;
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  const bindRow = rows.find((row) => row.id === bindId) ?? null;

  return (
    <div className="space-y-4">
      <PageHeader title={t("title")} />
      {error ? <p className="text-sm text-[#C0392B]">{error}</p> : null}
      {syncError ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          {t("outletsSyncStatus")}: {syncError}{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() =>
              void fetch("/api/labor/staff-outlets/sync-retry", { method: "POST" }).then(() =>
                setSyncError(null),
              )
            }
          >
            {t("outletsSyncRetry")}
          </button>
        </p>
      ) : null}
      <div className={DATA_TABLE_SHELL_CLASS}>
        <table className={DATA_TABLE_CLASS}>
          <thead>
            <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("name")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("code")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("role")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("card")}</th>
              <th className={DATA_TABLE_TH_LEFT_CLASS}>{tc("actions")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className={DATA_TABLE_TR_CLASS}>
                <td className={DATA_TABLE_TD_CLASS}>{row.fullName}</td>
                <td className={DATA_TABLE_TD_CLASS}>{row.staffCode}</td>
                <td className={DATA_TABLE_TD_CLASS}>{row.pinRole}</td>
                <td className={DATA_TABLE_TD_CLASS}>
                  {row.hasAccessCard ? t("bound", { last4: row.accessCardLast4 ?? "••••" }) : t("unbound")}
                </td>
                <td className={DATA_TABLE_TD_CLASS}>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={PRIMARY_BUTTON_CLASS}
                      disabled={busy}
                      onClick={() => {
                        setBindId(row.id);
                        setCapture("");
                      }}
                    >
                      {row.hasAccessCard ? t("rebind") : t("bind")}
                    </button>
                    {row.hasAccessCard ? (
                      <button
                        type="button"
                        className={SECONDARY_BUTTON_CLASS}
                        disabled={busy}
                        onClick={() => void revoke(row.id)}
                      >
                        {t("revoke")}
                      </button>
                    ) : (
                      <button type="button" className={SECONDARY_BUTTON_CLASS} disabled title={t("revokeDisabled")}>
                        {t("revoke")}
                      </button>
                    )}
                    <button
                      type="button"
                      className={SECONDARY_BUTTON_CLASS}
                      disabled={busy}
                      onClick={() => void openOutlets(row.id)}
                    >
                      {t("outlets")}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {capture && !bindId ? (
        <p className="text-sm text-[#27AE60]" role="status">
          {capture}
        </p>
      ) : null}
      <ModalShell
        open={Boolean(bindId)}
        title={t("bindTitle")}
        onClose={() => {
          setBindId(null);
          setCapture("");
        }}
      >
        <p className="text-sm text-[#34495E]">{bindRow?.fullName}</p>
        <p className="mt-2 text-sm font-medium text-[#2980B9]" data-testid="card-bind-ready">
          {t("bindHint")}
        </p>
        {capture && bindId ? <p className="mt-2 text-sm text-[#7F8C8D]">{capture}</p> : null}
      </ModalShell>
      <ModalShell
        open={Boolean(outletsStaffId)}
        title={t("outlets")}
        onClose={() => setOutletsStaffId(null)}
      >
        {fnbOnlyAssignments.length > 0 ? (
          <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
            {t("outletsFnbOnlyWarning", {
              list: fnbOnlyAssignments
                .map((o) => t("outletsFnbOnlyItem", { name: o.name, code: o.code }))
                .join(", "),
            })}
          </p>
        ) : null}
        <input
          type="search"
          className="mb-3 w-full rounded-lg border border-[#D5DADF] px-3 py-2 text-sm"
          placeholder={t("outletsSearch")}
          value={outletSearch}
          onChange={(e) => setOutletSearch(e.target.value)}
        />
        <ul className="max-h-64 space-y-2 overflow-y-auto">
          {outletChoices
            .filter((o) => {
              const q = outletSearch.trim().toLowerCase();
              if (!q) return true;
              return o.name.toLowerCase().includes(q) || o.id.toLowerCase().includes(q);
            })
            .map((o) => {
            const checked = selectedOutletIds.includes(o.id);
            const inactiveAssigned = o.active === false && checked;
            return (
              <li key={o.id} className="flex items-center gap-2 text-sm">
                <input
                  id={`outlet-${o.id}`}
                  type="checkbox"
                  checked={checked}
                  disabled={o.active === false && !checked}
                  onChange={() => {
                    setSelectedOutletIds((prev) =>
                      checked ? prev.filter((id) => id !== o.id) : [...prev, o.id],
                    );
                    if (!checked) setPrimaryOutletId((p) => p ?? o.id);
                  }}
                />
                <label htmlFor={`outlet-${o.id}`} className="flex-1 cursor-pointer">
                  {o.name}
                  {inactiveAssigned ? (
                    <span className="ml-1 text-xs text-[#C0392B]">({t("outletsDisabled")})</span>
                  ) : null}
                </label>
                <span className="text-xs text-[#7F8C8D]">{t("outletsPrimary")}</span>
                <input
                  type="radio"
                  name="primary-outlet"
                  checked={primaryOutletId === o.id}
                  disabled={!checked}
                  onChange={() => setPrimaryOutletId(o.id)}
                  aria-label={`${t("outletsPrimary")}: ${o.name}`}
                />
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            className={`${SECONDARY_BUTTON_CLASS} flex-1`}
            disabled={busy}
            onClick={() => setOutletsStaffId(null)}
          >
            {t("outletsCancel")}
          </button>
          <button
            type="button"
            className={`${PRIMARY_BUTTON_CLASS} flex-1`}
            disabled={busy || selectedOutletIds.length === 0}
            onClick={() => void saveOutlets()}
          >
            {t("outletsSave")}
          </button>
        </div>
      </ModalShell>
    </div>
  );
}
