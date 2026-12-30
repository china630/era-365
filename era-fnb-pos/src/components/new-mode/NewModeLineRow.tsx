"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import {
  ModalShell,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { FnbApiError } from "@/lib/api/client";
import { batchLineOp, lineOp } from "@/lib/api/tickets";
import type { OpenTicketRow } from "@/components/new-mode/NewModeOpsModals";
import LineOpConfirmModal, {
  type LineOpConfirmPayload,
} from "@/components/new-mode/LineOpConfirmModal";
import ManagerPinModal from "@/components/new-mode/ManagerPinModal";
import {
  lineOpNeedsManagerPinFromError,
  lineOpNeedsManagerPinUpfront,
} from "@/lib/new-mode/line-op-manager-pin";

export type OrderLine = {
  id: string;
  description: string;
  qty: number;
  unitPriceAzn: string | number;
  kitchenStatus?: string;
  lineOp?: string;
  menuItemId?: string | null;
  notes?: string | null;
};

type ReasonRow = {
  id: string;
  kind: string;
  labelAz: string;
  labelRu: string;
  labelEn: string;
  requiresManager?: boolean;
};

type Props = {
  line: OrderLine;
  azn: string;
  locale: string;
  readOnly?: boolean;
  canVoid: boolean;
  canIkram: boolean;
  reasons: ReasonRow[];
  openTickets: OpenTicketRow[];
  ticketId: string;
  onReload: () => void;
  onQty?: (line: OrderLine, qty: number) => Promise<void>;
  onMenuOpen?: () => void;
  onMoveLine?: (lineId: string) => void;
};

export default function NewModeLineRow({
  line,
  azn,
  locale,
  readOnly,
  canVoid,
  canIkram,
  reasons,
  ticketId,
  onReload,
  onQty,
  onMenuOpen,
  onMoveLine,
}: Props) {
  const t = useTranslations("newMode.lines");
  const tc = useTranslations("common");
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [opModal, setOpModal] = useState<"VOID" | "IKRAM" | "ZAY" | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [pendingOp, setPendingOp] = useState<LineOpConfirmPayload | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const fired = Boolean(line.kitchenStatus && line.kitchenStatus !== "NEW");
  const unfired = !line.kitchenStatus || line.kitchenStatus === "NEW";
  const opTag =
    line.lineOp === "IKRAM"
      ? t("tagIkram")
      : line.lineOp === "ZAY"
        ? t("tagZayi")
        : null;

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menuOpen]);

  async function applyLineOp(payload: LineOpConfirmPayload, managerPin?: string) {
    setBusy(true);
    try {
      await lineOp(ticketId, line.id, {
        op: payload.op,
        reasonId: payload.reasonId,
        qty: payload.qty,
        ...(managerPin ? { managerPin } : {}),
      });
      showSuccess(t("opOk"));
      onReload();
    } catch (err) {
      if (lineOpNeedsManagerPinFromError(err)) {
        setPendingOp(payload);
        setPinOpen(true);
        return;
      }
      const apiCode =
        err instanceof FnbApiError ? err.body.code : (err as { code?: string }).code;
      if (apiCode === "INVALID_MANAGER_PIN" || apiCode === "PIN_LOCKED") {
        throw Object.assign(err instanceof Error ? err : new Error("pin"), { code: apiCode });
      }
      showApiError(
        err instanceof FnbApiError ? err.body : (err as { error?: string }),
        tc("failed"),
      );
    } finally {
      setBusy(false);
      setOpModal(null);
    }
  }

  async function quickVoid() {
    const reason = reasons.find((r) => r.kind === "VOID");
    if (!reason) {
      showApiError({ error: t("reasonMissing") });
      return;
    }
    await applyLineOp({ op: "VOID", qty: line.qty, reasonId: reason.id });
  }

  async function saveNote() {
    setBusy(true);
    try {
      const res = await fetch(`/api/tickets/${ticketId}/lines/${line.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes: noteDraft }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, tc("failed"));
        return;
      }
      showSuccess(t("noteOk"));
      setNoteOpen(false);
      onReload();
    } finally {
      setBusy(false);
      setMenuOpen(false);
    }
  }

  async function repeatLine() {
    if (busy) return;
    setBusy(true);
    setMenuOpen(false);
    try {
      const res = await fetch(`/api/tickets/${ticketId}/lines`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: line.description,
          qty: line.qty,
          unitPriceAzn: Number(line.unitPriceAzn),
          menuItemPlu: undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showApiError(data, tc("failed"));
        return;
      }
      showSuccess(t("repeatOk"));
      onReload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={rootRef} className="relative mb-1 flex items-center gap-1 text-sm">
      <span className="min-w-0 flex-1 truncate">
        {line.description}
        {line.notes ? (
          <span className="ml-1 text-[0.625rem] text-[#7F8C8D]">({line.notes})</span>
        ) : null}
        {opTag ? (
          <span className="ml-1 rounded bg-[#F9E79F] px-1 text-[0.625rem] font-semibold text-[#7D6608]">
            {opTag}
          </span>
        ) : null}
      </span>
      {!readOnly && onQty && unfired ? (
        <>
          <button
            type="button"
            className="h-7 w-7 rounded border"
            disabled={busy}
            onClick={() => void onQty(line, Math.max(0, line.qty - 1))}
          >
            −
          </button>
          <span className="w-5 text-center tabular-nums">{line.qty}</span>
          <button
            type="button"
            className="h-7 w-7 rounded border"
            disabled={busy}
            onClick={() => void onQty(line, line.qty + 1)}
          >
            +
          </button>
        </>
      ) : (
        <span className="w-8 text-center tabular-nums">{line.qty}</span>
      )}
      <span className="w-14 text-right text-xs tabular-nums">
        {(line.qty * Number(line.unitPriceAzn)).toFixed(2)} {azn}
      </span>
      {canVoid && unfired ? (
        <button
          type="button"
          className="flex h-7 w-7 items-center justify-center rounded border text-[#C0392B]"
          aria-label={t("voidLine")}
          disabled={busy}
          onClick={() => void quickVoid()}
        >
          ✕
        </button>
      ) : null}
      <button
        type="button"
        className="flex h-7 w-7 items-center justify-center rounded border text-[#34495E]"
        aria-label={t("lineMenu")}
        disabled={busy}
        onClick={() => {
          onMenuOpen?.();
          setMenuOpen((v) => !v);
        }}
      >
        ⋮
      </button>
      {menuOpen ? (
        <ul className="absolute right-0 top-full z-30 m-0 min-w-[10rem] list-none rounded-lg border border-[#D5DADF] bg-white p-1 shadow-lg">
          <li>
            <button
              type="button"
              className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-[#F4F6F7]"
              onClick={() => {
                setMenuOpen(false);
                if (onMoveLine) onMoveLine(line.id);
                else showApiError({ error: t("moveNoTarget") });
              }}
            >
              {t("moveLine")}
            </button>
          </li>
          {canIkram ? (
            <li>
              <button
                type="button"
                className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-[#F4F6F7]"
                onClick={() => {
                  setMenuOpen(false);
                  setOpModal("IKRAM");
                }}
              >
                {t("ikram")}
              </button>
            </li>
          ) : null}
          {canIkram ? (
            <li>
              <button
                type="button"
                className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-[#F4F6F7]"
                onClick={() => {
                  setMenuOpen(false);
                  setOpModal("ZAY");
                }}
              >
                {t("zayi")}
              </button>
            </li>
          ) : null}
          {canVoid && fired ? (
            <li>
              <button
                type="button"
                className="w-full rounded px-2 py-1.5 text-left text-xs text-[#C0392B] hover:bg-[#FADBD8]"
                onClick={() => {
                  setMenuOpen(false);
                  setOpModal("VOID");
                }}
              >
                {t("voidLine")}
              </button>
            </li>
          ) : null}
          <li>
            <button
              type="button"
              className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-[#F4F6F7]"
              onClick={() => {
                setNoteDraft(line.notes ?? "");
                setNoteOpen(true);
                setMenuOpen(false);
              }}
            >
              {t("lineNote")}
            </button>
          </li>
          <li>
            <button
              type="button"
              className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-[#F4F6F7]"
              onClick={() => void repeatLine()}
            >
              {t("repeat")}
            </button>
          </li>
        </ul>
      ) : null}

      <LineOpConfirmModal
        open={opModal != null}
        op={opModal ?? "VOID"}
        lineLabel={line.description}
        maxQty={line.qty}
        locale={locale}
        reasons={reasons}
        busy={busy}
        onClose={() => setOpModal(null)}
        onConfirm={(payload) => {
          const reason = reasons.find((r) => r.id === payload.reasonId);
          if (lineOpNeedsManagerPinUpfront(payload.op, reason)) {
            setPendingOp(payload);
            setPinOpen(true);
            setOpModal(null);
            return;
          }
          void applyLineOp(payload);
        }}
      />

      <ManagerPinModal
        open={pinOpen}
        busy={busy}
        onClose={() => {
          setPinOpen(false);
          setPendingOp(null);
        }}
        onSubmit={async (pin) => {
          if (!pendingOp) return;
          if (pendingOp.op === "IKRAM" || pendingOp.op === "ZAY") {
            setBusy(true);
            try {
              await batchLineOp(ticketId, {
                managerPin: pin,
                items: [
                  {
                    lineId: line.id,
                    op: pendingOp.op,
                    reasonId: pendingOp.reasonId,
                    qty: pendingOp.qty,
                  },
                ],
              });
              showSuccess(t("opOk"));
              setPinOpen(false);
              setPendingOp(null);
              onReload();
            } catch (err) {
              const apiCode =
                err instanceof FnbApiError ? err.body.code : (err as { code?: string }).code;
              if (apiCode === "INVALID_MANAGER_PIN" || apiCode === "PIN_LOCKED") {
                throw Object.assign(err instanceof Error ? err : new Error("pin"), { code: apiCode });
              }
              showApiError(
                err instanceof FnbApiError ? err.body : (err as { error?: string }),
                tc("failed"),
              );
            } finally {
              setBusy(false);
            }
            return;
          }
          return applyLineOp(pendingOp, pin);
        }}
      />

      <ModalShell open={noteOpen} onClose={() => setNoteOpen(false)} title={t("lineNote")} maxWidthClass="max-w-md">
        <label className="text-sm">
          {t("lineNoteHint")}
          <input
            className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
            value={noteDraft}
            maxLength={500}
            onChange={(e) => setNoteDraft(e.target.value)}
          />
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => setNoteOpen(false)}>
            {tc("cancel")}
          </button>
          <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy} onClick={() => void saveNote()}>
            {tc("save")}
          </button>
        </div>
      </ModalShell>
    </div>
  );
}