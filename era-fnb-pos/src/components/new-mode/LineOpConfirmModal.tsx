"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ModalShell,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";
import { useTranslations } from "next-intl";
import { useModalEscape } from "@/components/new-mode/use-modal-escape";

type ReasonRow = { id: string; kind: string; labelAz: string; labelRu: string; labelEn: string };

export type LineOpConfirmPayload = {
  op: "VOID" | "IKRAM" | "ZAY";
  qty: number;
  reasonId: string;
};

type Props = {
  open: boolean;
  op: "VOID" | "IKRAM" | "ZAY";
  lineLabel: string;
  maxQty: number;
  locale: string;
  reasons: ReasonRow[];
  busy?: boolean;
  onClose: () => void;
  onConfirm: (payload: LineOpConfirmPayload) => void;
};

function reasonLabel(row: ReasonRow, locale: string): string {
  if (locale === "ru") return row.labelRu || row.labelAz;
  if (locale === "en") return row.labelEn || row.labelAz;
  return row.labelAz;
}

export default function LineOpConfirmModal({
  open,
  op,
  lineLabel,
  maxQty,
  locale,
  reasons,
  busy,
  onClose,
  onConfirm,
}: Props) {
  const t = useTranslations("newMode.lines");
  const tc = useTranslations("common");
  const filtered = useMemo(
    () =>
      reasons.filter(
        (r) => r.kind === op || r.kind === "ANY" || (op === "VOID" && r.kind === "VOID"),
      ),
    [reasons, op],
  );
  const [qty, setQty] = useState(maxQty);
  const [reasonId, setReasonId] = useState("");

  useEffect(() => {
    if (!open) return;
    setQty(maxQty);
    const first =
      reasons.find(
        (r) => r.kind === op || r.kind === "ANY" || (op === "VOID" && r.kind === "VOID"),
      )?.id ?? "";
    setReasonId(first);
  }, [open, op, lineLabel, maxQty, reasons]);

  useModalEscape(open, onClose);

  const title =
    op === "VOID" ? t("voidLine") : op === "IKRAM" ? t("ikram") : t("zayi");

  return (
    <ModalShell open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <p className="text-sm text-[#34495E]">{lineLabel}</p>
      {maxQty > 1 ? (
        <label className="mt-3 block text-sm">
          {t("opQty")}
          <input
            className={`${MODAL_INPUT_CLASS} mt-1 w-24`}
            type="number"
            min={1}
            max={maxQty}
            value={qty}
            onChange={(e) => setQty(Math.min(maxQty, Math.max(1, Number(e.target.value) || 1)))}
          />
        </label>
      ) : null}
      {filtered.length > 0 ? (
        <label className="mt-3 block text-sm">
          {t("opReason")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
            value={reasonId}
            onChange={(e) => setReasonId(e.target.value)}
          >
            {filtered.map((r) => (
              <option key={r.id} value={r.id}>
                {reasonLabel(r, locale)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="mt-2 text-xs text-[#C0392B]">{t("reasonMissing")}</p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={busy} onClick={onClose}>
          {tc("cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={busy || !reasonId}
          onClick={() => onConfirm({ op, qty, reasonId })}
        >
          {tc("confirm", { defaultValue: "OK" })}
        </button>
      </div>
    </ModalShell>
  );
}