"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { apiFetch } from "../../../lib/api-client";
import { useRequireAuth } from "../../../lib/use-require-auth";
import { PageHeader } from "../../../components/layout/page-header";
import { FinanceEmptyTableRow } from "../../../components/finance-empty-table-row";
import {
  CARD_CONTAINER_CLASS,
  DATA_TABLE_CLASS,
  DATA_TABLE_HEAD_ROW_CLASS,
  DATA_TABLE_TD_CLASS,
  DATA_TABLE_TH_LEFT_CLASS,
  DATA_TABLE_TR_CLASS,
  DATA_TABLE_VIEWPORT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from "../../../lib/design-system";

type ParkRow = {
  id: string;
  externalSku: string;
  qty: number;
  purpose: string;
  sourceKind: string;
  sourceReference: string;
  businessDate?: string | null;
};

export default function SatelliteSkuMappingPage() {
  const { t } = useTranslation();
  const { ready, token } = useRequireAuth();
  const [rows, setRows] = useState<ParkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [productId, setProductId] = useState("");
  const [selectedSku, setSelectedSku] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    const res = await apiFetch("/api/inventory/satellite-sku-mapping");
    if (!res.ok) {
      toast.error(t("inventory.skuMappingError"));
      setRows([]);
    } else {
      setRows(await res.json());
    }
    setLoading(false);
  }, [token, t]);

  useEffect(() => {
    if (!ready || !token) return;
    void load();
  }, [load, ready, token]);

  async function submitMap() {
    if (!selectedSku || !productId.trim()) return;
    const res = await apiFetch("/api/inventory/satellite-sku-mapping", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ externalSku: selectedSku, productId: productId.trim() }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(body.message ?? t("inventory.skuMappingError"));
      return;
    }
    toast.success(t("inventory.skuMappingSuccess", { count: body.reposted ?? 0 }));
    setSelectedSku(null);
    setProductId("");
    void load();
  }

  if (!ready || !token) return null;

  return (
    <div className="space-y-6">
      <PageHeader title={t("inventory.skuMappingTitle")} subtitle={t("inventory.skuMappingHint")} />
      <div className={CARD_CONTAINER_CLASS}>
        <div className={DATA_TABLE_VIEWPORT_CLASS}>
          <table className={DATA_TABLE_CLASS}>
            <thead>
              <tr className={DATA_TABLE_HEAD_ROW_CLASS}>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("inventory.skuMappingExternalSku")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("inventory.skuMappingQty")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("inventory.skuMappingPurpose")}</th>
                <th className={DATA_TABLE_TH_LEFT_CLASS}>{t("inventory.skuMappingSource")}</th>
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 ? (
                <FinanceEmptyTableRow colSpan={4} message={t("inventory.skuMappingEmpty")} />
              ) : (
                rows.map((row) => (
                  <tr
                    key={row.id}
                    className={`${DATA_TABLE_TR_CLASS} cursor-pointer ${selectedSku === row.externalSku ? "bg-slate-100" : ""}`}
                    onClick={() => setSelectedSku(row.externalSku)}
                  >
                    <td className={DATA_TABLE_TD_CLASS}>{row.externalSku}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{row.qty}</td>
                    <td className={DATA_TABLE_TD_CLASS}>{row.purpose}</td>
                    <td className={DATA_TABLE_TD_CLASS}>
                      {row.sourceKind} · {row.sourceReference}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {selectedSku ? (
        <p className="text-sm text-[#7F8C8D]">
          {t("inventory.skuMappingExternalSku")}: <strong>{selectedSku}</strong>
        </p>
      ) : null}
      <SkuMappingProductIdField productId={productId} setProductId={setProductId} t={t} />
      <button
        type="button"
        className={PRIMARY_BUTTON_CLASS}
        disabled={!selectedSku || !productId.trim()}
        onClick={() => void submitMap()}
      >
        {t("inventory.skuMappingSubmit")}
      </button>
    </div>
  );
}

function SkuMappingProductIdField({
  productId,
  setProductId,
  t,
}: {
  productId: string;
  setProductId: (v: string) => void;
  t: (k: string) => string;
}) {
  return (
    <label className="block text-sm max-w-md">
      <span className="mb-1 block">{t("inventory.skuMappingProductId")}</span>
      <input
        className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        value={productId}
        onChange={(e) => setProductId(e.target.value)}
        placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
      />
    </label>
  );
}