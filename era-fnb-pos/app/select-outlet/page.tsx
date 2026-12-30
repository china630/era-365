"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  AuthPublicShell,
  PRIMARY_BUTTON_CLASS,
  parseApiError,
  showApiError,
} from "@era/satellite-kit/ui";
import { useLocale } from "next-intl";
import type { Locale } from "@era/i18n-common";
import {
  capabilitiesFromOutletRow,
  homePathForCapabilities,
} from "@/lib/outlet-capabilities";
import PosUiModeToggle, { usePosUiMode } from "@/components/PosUiModeToggle";

type OutletRow = {
  id: string;
  code: string;
  name: string;
  capTill?: boolean;
  capTables?: boolean;
  capBuffetPlanner?: boolean;
  shapeHint?: string | null;
  shiftOpen?: boolean;
  openTables?: number;
  openTotalAzn?: number;
};

export default function SelectOutletPage() {
  const t = useTranslations("selectOutlet");
  const elektra = useTranslations("elektra");
  const tAuth = useTranslations("auth");
  const locale = useLocale() as Locale;
  const [mode] = usePosUiMode();
  const [outlets, setOutlets] = useState<OutletRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [staffName, setStaffName] = useState("");
  const [pinSession, setPinSession] = useState(false);
  const [pinModalOutlet, setPinModalOutlet] = useState<OutletRow | null>(null);
  const [switchPin, setSwitchPin] = useState("");

  const load = useCallback(() => {
    setLoadError("");
    return fetch("/api/outlets")
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok) {
          setLoadFailed(true);
          setLoadError(parseApiError(d, t("loadFailed")));
          setOutlets([]);
          return [] as OutletRow[];
        }
        const rows = Array.isArray(d?.outlets) ? (d.outlets as OutletRow[]) : [];
        setOutlets(rows);
        setLoadFailed(false);
        return rows;
      })
      .catch(() => {
        setLoadFailed(true);
        setLoadError(t("loadFailed"));
        setOutlets([]);
        return [] as OutletRow[];
      });
  }, [t]);

  async function pick(outlet: OutletRow) {
    if (pinSession) {
      setPinModalOutlet(outlet);
      setSwitchPin("");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/outlets/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outletId: outlet.id }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showApiError(data, t("selectFailed"));
        return;
      }
      const caps = capabilitiesFromOutletRow(outlet);
      window.location.href = homePathForCapabilities(caps);
    } finally {
      setBusy(false);
    }
  }

  async function confirmPinSwitch() {
    if (!pinModalOutlet || switchPin.length < 4) return;
    setBusy(true);
    try {
      const res = await fetch("/api/auth/pin/switch-outlet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outletId: pinModalOutlet.id, pin: switchPin }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showApiError(data, t("pinSwitchFailed"));
        return;
      }
      const caps = capabilitiesFromOutletRow(pinModalOutlet);
      window.location.href = homePathForCapabilities(caps);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void (async () => {
      const me = await fetch("/api/auth/me")
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null);
      if (typeof me?.fullName === "string") setStaffName(me.fullName);
      const isPin = me?.pin === true;
      if (isPin) setPinSession(true);
      const rows = await load();
      if (isPin && Array.isArray(me?.assignedOutlets) && me.assignedOutlets.length === 1) {
        window.location.href = "/floor";
        return;
      }
      if (rows.length === 1 && mode === "classic" && !isPin) {
        await pick(rows[0]!);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- auto-pick once on mount
  }, [load, mode]);

  if (mode === "elektra") {
    return (
      <div className="flex min-h-screen flex-col bg-[#EBEDF0]">
        <header className="flex h-14 items-center justify-between border-b border-[#D5DADF] bg-white px-4">
          <div className="flex items-center gap-2">
            <span className="text-base font-semibold text-[#2980B9]">ERA F&B</span>
            {staffName ? (
              <span className="rounded-full bg-[#F4F6F7] px-2.5 py-1 text-xs font-semibold">{staffName}</span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <PosUiModeToggle compact />
            <span className="text-xs text-[#1E8449]">{elektra("online")}</span>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 p-6">
          <h1 className="mb-4 text-xl font-semibold text-[#2C3E50]">{t("title")}</h1>
          {loadFailed ? (
            <p role="alert" className="text-sm text-[#E74C3C]">
              {loadError || t("loadFailed")}
            </p>
          ) : null}
          {outlets.length === 0 && !loadFailed ? (
            <p className="text-sm text-[#7F8C8D]">{t("empty")}</p>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {outlets.map((outlet, index) => {
              const caps = capabilitiesFromOutletRow(outlet);
              const tint = ["#2980B9", "#1E8449", "#D68910"][index % 3];
              return (
                <button
                  key={outlet.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void pick(outlet)}
                  className="overflow-hidden rounded-2xl border border-[#D5DADF] bg-white text-left shadow-sm hover:border-[#2980B9]"
                >
                  <div className="h-24" style={{ background: `linear-gradient(135deg, ${tint}, #EBEDF0)` }} />
                  <div className="space-y-1 p-4">
                    <p className="text-lg font-semibold text-[#2C3E50]">{outlet.name}</p>
                    <p className="text-xs text-[#7F8C8D]">
                      {outlet.code}
                      {caps.shapeHint ? ` · ${t(`shape.${caps.shapeHint}`)}` : ""}
                    </p>
                    <p className="text-sm">{outlet.shiftOpen ? elektra("shiftOpen") : elektra("shiftClosed")}</p>
                    <p className="text-sm">{elektra("openTables", { count: outlet.openTables ?? 0 })}</p>
                    {outlet.openTotalAzn != null ? (
                      <p className="text-sm font-semibold tabular-nums">
                        {elektra("openTotal", { amount: Number(outlet.openTotalAzn).toFixed(2) })}
                      </p>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </main>
        {pinModalOutlet ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white p-4 shadow-lg">
              <p className="mb-2 text-sm font-semibold text-[#2C3E50]">{t("pinSwitchTitle")}</p>
              <p className="mb-3 text-xs text-[#7F8C8D]">{pinModalOutlet.name}</p>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                className="mb-3 w-full rounded-lg border border-[#D5DADF] px-3 py-2 text-center tracking-widest"
                value={switchPin}
                onChange={(e) => setSwitchPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  className="flex-1 rounded-lg border border-[#D5DADF] px-3 py-2 text-sm"
                  onClick={() => setPinModalOutlet(null)}
                >
                  {t("pinSwitchCancel")}
                </button>
                <button
                  type="button"
                  disabled={busy || switchPin.length < 4}
                  className={`${PRIMARY_BUTTON_CLASS} flex-1`}
                  onClick={() => void confirmPinSwitch()}
                >
                  {t("pinSwitchConfirm")}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <AuthPublicShell
      locale={locale}
      title={t("title")}
      localeLabels={{
        groupAria: tAuth("localeToggleAria"),
        az: tAuth("localeAz"),
        ru: tAuth("localeRu"),
        en: tAuth("localeEn"),
      }}
    >
      <div className="mb-3 flex justify-end">
        <PosUiModeToggle compact />
      </div>
      <p className="mb-4 text-center text-sm text-[#7F8C8D]">{t("hint")}</p>
      {loadFailed ? (
        <p role="alert" className="text-center text-sm text-[#E74C3C]">
          {loadError || t("loadFailed")}
        </p>
      ) : null}
      {outlets.length === 0 && !loadFailed ? (
        <p className="text-center text-sm text-[#7F8C8D]">{t("empty")}</p>
      ) : null}
      <div className="mx-auto grid max-w-lg gap-3">
        {outlets.map((o) => {
          const caps = capabilitiesFromOutletRow(o);
          return (
            <button
              key={o.id}
              type="button"
              disabled={busy}
              className={`${PRIMARY_BUTTON_CLASS} w-full justify-start px-4 py-4 text-left`}
              onClick={() => void pick(o)}
            >
              <span className="block text-base font-semibold">{o.name}</span>
              <span className="mt-1 block text-xs opacity-80">
                {o.code}
                {caps.shapeHint ? ` · ${t(`shape.${caps.shapeHint}`)}` : ""}
              </span>
            </button>
          );
        })}
      </div>
      {pinModalOutlet ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-4 shadow-lg">
            <p className="mb-2 text-sm font-semibold text-[#2C3E50]">{t("pinSwitchTitle")}</p>
            <p className="mb-3 text-xs text-[#7F8C8D]">{pinModalOutlet.name}</p>
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              className="mb-3 w-full rounded-lg border border-[#D5DADF] px-3 py-2 text-center tracking-widest"
              value={switchPin}
              onChange={(e) => setSwitchPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
            />
            <div className="flex gap-2">
              <button
                type="button"
                className="flex-1 rounded-lg border border-[#D5DADF] px-3 py-2 text-sm"
                onClick={() => setPinModalOutlet(null)}
              >
                {t("pinSwitchCancel")}
              </button>
              <button
                type="button"
                disabled={busy || switchPin.length < 4}
                className={`${PRIMARY_BUTTON_CLASS} flex-1`}
                onClick={() => void confirmPinSwitch()}
              >
                {t("pinSwitchConfirm")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AuthPublicShell>
  );
}
