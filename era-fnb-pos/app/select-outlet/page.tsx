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

  useEffect(() => {
    void fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((me) => {
        if (typeof me?.fullName === "string") setStaffName(me.fullName);
      })
      .catch(() => undefined);
    void load().then((rows) => {
      if (rows.length === 1 && mode === "classic") {
        void pick(rows[0]!);
      }
    });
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
                    <p className="text-sm font-semibold tabular-nums">
                      {elektra("openTotal", { amount: (outlet.openTotalAzn ?? 0).toFixed(2) })}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </main>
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
    </AuthPublicShell>
  );
}
