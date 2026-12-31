"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import FbPosNav from "@/components/FbPosNav";

type NeedsRow = {
  id: string;
  ticketId: string;
  description: string;
  qty: string;
  businessDate: string;
};

type StockWriteOffAdmin = {
  effectiveTiming: string;
  externalWarehouseUrl: string;
  needsMapping: NeedsRow[];
};

export default function StockWriteOffAdminPage() {
  const t = useTranslations("admin.stockWriteOff");
  const tc = useTranslations("common");
  const [data, setData] = useState<StockWriteOffAdmin | null>(null);
  const [timing, setTiming] = useState("DEFAULT");
  const [warehouseUrl, setWarehouseUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [skuDraft, setSkuDraft] = useState<Record<string, string>>({});

  function effectiveTimingLabel(mode: string): string {
    switch (mode) {
      case "DEFAULT":
        return t("timingDefault");
      case "NIGHT_AUDIT":
        return t("timingNightAudit");
      case "IMMEDIATE":
        return t("timingImmediate");
      case "DISABLED":
        return t("timingDisabled");
      case "LEGACY_PAY":
        return t("timingLegacyPay");
      default:
        return mode;
    }
  }

  const reload = useCallback(() => {
    fetch("/api/admin/stock-write-off")
      .then(async (res) => {
        if (!res.ok) throw new Error(`${res.status}`);
        const json = (await res.json()) as StockWriteOffAdmin & { policy?: { timingMode?: string } };
        setData(json);
        setTiming(json.policy?.timingMode ?? "DEFAULT");
        setWarehouseUrl(json.externalWarehouseUrl ?? "");
      })
      .catch((e) => setError(e instanceof Error ? e.message : t("loadFailed")));
  }, [t]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function saveSettings() {
    setError(null);
    const res = await fetch("/api/admin/stock-write-off", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timingMode: timing,
        externalWarehouseUrl: warehouseUrl,
      }),
    });
    if (!res.ok) {
      setError(`${res.status}`);
      return;
    }
    reload();
  }

  async function remap(recordId: string) {
    const sku = skuDraft[recordId]?.trim();
    if (!sku) return;
    setError(null);
    const res = await fetch("/api/admin/stock-write-off/remap-sku", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordId, sku }),
    });
    if (!res.ok) {
      setError(`${res.status}`);
      return;
    }
    reload();
  }

  return (
    <>
      <FbPosNav />
      <h1 className="mb-4 text-xl font-semibold">{t("title")}</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!data && !error && <p className="text-sm text-gray-500">{tc("loading")}</p>}
      {data && (
        <div className="max-w-3xl space-y-6 text-sm">
          <p>
            <span className="font-medium">{t("effectiveTiming")}:</span>{" "}
            {effectiveTimingLabel(data.effectiveTiming)}
          </p>
          <label className="block space-y-1">
            <span className="font-medium">{t("timingMode")}</span>
            <select
              className="block w-full rounded border px-2 py-1"
              value={timing}
              onChange={(e) => setTiming(e.target.value)}
            >
              <option value="DEFAULT">{t("timingDefault")}</option>
              <option value="NIGHT_AUDIT">{t("timingNightAudit")}</option>
              <option value="IMMEDIATE">{t("timingImmediate")}</option>
              <option value="DISABLED">{t("timingDisabled")}</option>
              <option value="LEGACY_PAY">{t("timingLegacyPay")}</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="font-medium">{t("externalWarehouseUrl")}</span>
            <input
              className="block w-full rounded border px-2 py-1"
              value={warehouseUrl}
              onChange={(e) => setWarehouseUrl(e.target.value)}
              placeholder="https://"
            />
          </label>
          <button
            type="button"
            className="rounded bg-slate-800 px-3 py-1.5 text-white"
            onClick={() => void saveSettings()}
          >
            {tc("save")}
          </button>
          <section>
            <h2 className="mb-2 font-medium">{t("needsMappingTitle")}</h2>
            {data.needsMapping.length === 0 && <p className="text-gray-500">{t("needsMappingEmpty")}</p>}
            <ul className="space-y-3">
              {data.needsMapping.map((row) => (
                <li key={row.id} className="rounded border p-3">
                  <p>{row.description}</p>
                  <p className="text-xs text-gray-500">
                    {row.businessDate.slice(0, 10)} · {t("qty")} {row.qty}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <input
                      className="flex-1 rounded border px-2 py-1"
                      value={skuDraft[row.id] ?? ""}
                      onChange={(e) =>
                        setSkuDraft((m) => ({ ...m, [row.id]: e.target.value }))
                      }
                      placeholder={t("skuPlaceholder")}
                    />
                    <button
                      type="button"
                      className="rounded border px-2 py-1"
                      onClick={() => void remap(row.id)}
                    >
                      {t("remap")}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}