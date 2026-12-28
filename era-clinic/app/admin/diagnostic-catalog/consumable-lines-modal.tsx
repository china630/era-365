"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Field, ModalFooter, ModalShell } from "@era/satellite-kit/ui";

type Basis = "PER_SERVICE" | "PER_COLLECTION";
type Row = { sku: string; qty: string; loss: string; basis: Basis };

export function ConsumableLinesModal(props: {
  open: boolean;
  serviceId: string | null;
  serviceKind: "LAB" | "DIAGNOSTIC" | "VISIT" | null;
  title: string;
  onClose: () => void;
}) {
  const t = useTranslations("adminDiagnosticCatalog");
  const tc = useTranslations("common");
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!props.open || !props.serviceId || !props.serviceKind) return;
    setError("");
    void fetch(
      `/api/admin/service-consumables?serviceKind=${props.serviceKind}&serviceId=${encodeURIComponent(props.serviceId)}`,
    )
      .then((res) => res.json())
      .then((payload) => {
        const list = (payload.data ?? payload) as Array<{
          sku: string;
          qty: number;
          lossCoefficient: number;
          basis: string;
        }>;
        if (!Array.isArray(list)) return;
        setRows(
          list.map((row) => ({
            sku: row.sku,
            qty: String(row.qty),
            loss: String(row.lossCoefficient ?? 0),
            basis: row.basis === "PER_COLLECTION" ? "PER_COLLECTION" : "PER_SERVICE",
          })),
        );
      })
      .catch(() => setError(t("consumablesLoadFailed")));
  }, [props.open, props.serviceId, props.serviceKind, t]);

  async function save() {
    if (!props.serviceId || !props.serviceKind) return;
    const lines = rows
      .map((row) => ({
        sku: row.sku.trim(),
        qty: Number(row.qty),
        lossCoefficient: Number(row.loss),
        basis: row.basis,
      }))
      .filter((row) => row.sku);
    if (lines.some((row) => !(row.qty > 0) || !(row.lossCoefficient >= 0) || !Number.isFinite(row.lossCoefficient))) {
      setError(t("consumablesInvalid"));
      return;
    }
    const res = await fetch("/api/admin/service-consumables", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        serviceKind: props.serviceKind,
        serviceId: props.serviceId,
        lines,
      }),
    });
    if (!res.ok) {
      setError(t("consumablesSaveFailed"));
      return;
    }
    props.onClose();
  }

  return (
    <ModalShell
      open={props.open}
      title={t("consumablesFor", { service: props.title })}
      closeLabel={tc("close")}
      onClose={props.onClose}
      maxWidthClass="max-w-3xl w-full"
    >
      <p className="mb-3 text-xs opacity-70">{t("consumablesHint")}</p>
      {error ? <p className="mb-2 text-sm text-red-700">{error}</p> : null}
      <div className="flex flex-col gap-2">
        {rows.map((row, index) => (
          <div key={index} className="grid grid-cols-[1.4fr_0.6fr_0.6fr_1fr_auto] gap-2">
            <Field
              preset="shortText"
              label={t("consumableSku")}
              value={row.sku}
              onChange={(e) =>
                setRows((prev) => prev.map((item, i) => (i === index ? { ...item, sku: e.target.value } : item)))
              }
            />
            <Field
              preset="count"
              label={t("consumableQty")}
              value={row.qty}
              onChange={(e) =>
                setRows((prev) => prev.map((item, i) => (i === index ? { ...item, qty: e.target.value } : item)))
              }
            />
            <Field
              preset="shortText"
              label={t("consumableLoss")}
              value={row.loss}
              onChange={(e) =>
                setRows((prev) => prev.map((item, i) => (i === index ? { ...item, loss: e.target.value } : item)))
              }
            />
            <label className="flex flex-col gap-1 text-[0.8125rem]">
              <span className="text-sm opacity-80">{t("consumableBasis")}</span>
              <select
                className="rounded border px-2 py-1"
                value={row.basis}
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((item, i) =>
                      i === index ? { ...item, basis: e.target.value as Basis } : item,
                    ),
                  )
                }
              >
                <option value="PER_SERVICE">{t("basisPerService")}</option>
                <option value="PER_COLLECTION">{t("basisPerCollection")}</option>
              </select>
            </label>
            <button
              type="button"
              className="self-end px-2 py-1 text-sm"
              onClick={() => setRows((prev) => prev.filter((_, i) => i !== index))}
            >
              {tc("delete")}
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="mt-3 text-sm underline"
        onClick={() => setRows((prev) => [...prev, { sku: "", qty: "1", loss: "0", basis: "PER_SERVICE" }])}
      >
        {t("consumableAdd")}
      </button>
      <ModalFooter
        onCancel={props.onClose}
        cancelLabel={tc("cancel")}
        onSubmit={() => void save()}
        submitLabel={tc("save")}
      />
    </ModalShell>
  );
}
