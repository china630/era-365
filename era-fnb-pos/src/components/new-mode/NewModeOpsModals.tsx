"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale } from "next-intl";
import {
  ModalShell,
  MODAL_CHECKBOX_CLASS,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { useTranslations } from "next-intl";
import { FnbApiError } from "@/lib/api/client";
import { batchLineOp, batchMoveLines, mergeTickets } from "@/lib/api/tickets";
import { useManagerApproval } from "@/components/new-mode/ManagerApprovalProvider";
import { useModalEscape } from "@/components/new-mode/use-modal-escape";
import type { ManagerConfirmation } from "@/lib/api/manager-requests";
import { CrossOutletTransferFields } from "@/components/new-mode/CrossOutletTransferFields";
import { executeOutletTransferApi } from "@/lib/api/outlet-transfer";

export type OpenTicketRow = {
  id: string;
  dayNo?: number | null;
  totalAzn?: string | number;
  table?: { code?: string; name?: string | null } | null;
  waiterLabel?: string | null;
};

type TablePick = { id: string; code: string; currentTicketId?: string | null };

type OpenTicketsModalProps = {
  open: boolean;
  rows: OpenTicketRow[];
  onClose: () => void;
  onSelect: (row: OpenTicketRow) => void;
};

export function OpenTicketsModal({ open, rows, onClose, onSelect }: OpenTicketsModalProps) {
  const t = useTranslations("newMode.ops");
  return (
    <ModalShell open={open} onClose={onClose} title={t("openTicketsTitle")}>
      {rows.length === 0 ? <p className="text-sm text-[#7F8C8D]">{t("openTicketsEmpty")}</p> : null}
      <ul className="max-h-80 list-none space-y-1 overflow-y-auto p-0">
        {rows.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className="flex w-full items-center justify-between rounded border border-[#EBEDF0] px-3 py-2 text-sm hover:bg-[#F4F6F7]"
              onClick={() => onSelect(row)}
            >
              <span>
                {row.table?.code ?? "—"} #{row.dayNo ?? row.id.slice(0, 6)} · {row.waiterLabel ?? "—"}
              </span>
              <span className="tabular-nums">{Number(row.totalAzn ?? 0).toFixed(2)}</span>
            </button>
          </li>
        ))}
      </ul>
    </ModalShell>
  );
}

type MoveTableModalProps = {
  open: boolean;
  tables: TablePick[];
  ticketId: string | null;
  fromTableCode?: string | null;
  currentOutletId?: string | null;
  canTransferOutlets?: boolean;
  busy: boolean;
  hasPermission: boolean;
  hasTransferPermission?: boolean;
  onClose: () => void;
  onMoved: () => void;
  onBusyChange?: (busy: boolean) => void;
};

export function MoveTableModal({
  open,
  tables,
  ticketId,
  fromTableCode,
  busy,
  onClose,
  onMoved,
  onBusyChange,
  hasPermission,
  hasTransferPermission = false,
  currentOutletId,
  canTransferOutlets = false,
}: MoveTableModalProps) {
  const t = useTranslations("newMode.ops");
  const tc = useTranslations("common");
  const approval = useManagerApproval();
  const [targetTableId, setTargetTableId] = useState<string | null>(null);
  const [targetOutletId, setTargetOutletId] = useState(currentOutletId ?? "");
  const [foreignTables, setForeignTables] = useState<TablePick[]>([]);
  const [confirm, setConfirm] = useState(false);
  const canPickCrossOutlet = hasPermission || hasTransferPermission;
  const crossOutlet =
    canPickCrossOutlet &&
    Boolean(targetOutletId) &&
    Boolean(currentOutletId) &&
    targetOutletId !== currentOutletId;
  const tableChoices = crossOutlet ? foreignTables : tables.filter((tbl) => !tbl.currentTicketId);
  const fromCode =
    fromTableCode ??
    tables.find((tbl) => tbl.currentTicketId === ticketId)?.code ??
    "—";
  const toCode = (crossOutlet ? foreignTables : tables).find((tbl) => tbl.id === targetTableId)?.code;

  const closeAll = useCallback(() => {
    setTargetTableId(null);
    setConfirm(false);
    onClose();
  }, [onClose]);

  useModalEscape(open, closeAll);

  return (
    <ModalShell open={open} onClose={closeAll} title={t("moveTableTitle")} maxWidthClass="max-w-xl">
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded border border-[#EBEDF0] p-2">
          <p className="text-xs font-semibold uppercase text-[#7F8C8D]">{t("moveFrom")}</p>
          <p className="text-base font-bold">{fromCode ?? "—"}</p>
        </div>
        <div className="rounded border border-[#EBEDF0] p-2">
          <p className="text-xs font-semibold uppercase text-[#7F8C8D]">{t("moveTo")}</p>
          <p className="text-base font-bold">{toCode ?? t("movePickTarget")}</p>
        </div>
      </div>
      <CrossOutletTransferFields
        enabled={canPickCrossOutlet}
        currentOutletId={currentOutletId}
        targetOutletId={targetOutletId}
        onTargetOutletId={(id) => {
          setTargetOutletId(id);
          setTargetTableId(null);
        }}
        onForeignTablesLoaded={(rows) =>
          setForeignTables(
            rows.map((r) => ({
              id: r.id,
              code: r.code,
              currentTicketId: r.openTicketId,
            })),
          )
        }
      />
      {!confirm ? (
        <div className="mt-3 grid max-h-64 grid-cols-3 gap-2 overflow-y-auto">
          {tableChoices.map((tbl) => (
              <button
                key={tbl.id}
                type="button"
                disabled={busy || !ticketId}
                className={`rounded border px-2 py-3 text-sm font-semibold hover:border-[#2980B9] disabled:opacity-50 ${
                  targetTableId === tbl.id ? "border-[#2980B9] bg-[#EAF3FB]" : ""
                }`}
                onClick={() => setTargetTableId(tbl.id)}
              >
                {tbl.code}
              </button>
            ))}
        </div>
      ) : (
        <p className="mt-3 text-sm">{t("moveConfirmText", { from: fromCode ?? "—", to: toCode ?? "—" })}</p>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={closeAll}>
          {tc("cancel")}
        </button>
        {!confirm ? (
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={busy || !ticketId || !targetTableId}
            onClick={() => setConfirm(true)}
          >
            {t("stepNext")}
          </button>
        ) : (
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={busy || !ticketId || !targetTableId}
            onClick={() => {
              if (!ticketId || !targetTableId) return;
              onBusyChange?.(true);
              void approval
                .runProtected({
                  operationType: crossOutlet ? "TRANSFER_OUTLET_TABLE" : "MOVE_TABLE",
                  operationLabel: t("moveTableTitle"),
                  ticketId,
                  hasPermission: crossOutlet ? hasTransferPermission : hasPermission,
                  queueParams: crossOutlet
                    ? { targetOutletId, targetTableId }
                    : { tableId: targetTableId },
                  execute: async (confirmation?: ManagerConfirmation) => {
                    if (crossOutlet) {
                      await executeOutletTransferApi(ticketId, {
                        mode: "FULL_TABLE",
                        targetOutletId,
                        targetTableId: targetTableId ?? undefined,
                        managerConfirmation: confirmation,
                      });
                    } else {
                      const res = await fetch(`/api/tickets/${ticketId}/move`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          tableId: targetTableId,
                          ...(confirmation ? { managerConfirmation: confirmation } : {}),
                        }),
                      });
                      const data = await res.json().catch(() => ({}));
                      if (!res.ok) {
                        throw new FnbApiError(res.status, data);
                      }
                    }
                    showSuccess(t("moveOk"));
                    closeAll();
                    onMoved();
                  },
                  onQueued: () => {
                    closeAll();
                    onMoved();
                  },
                })
                .finally(() => onBusyChange?.(false));
            }}
          >
            {t("moveConfirmBtn")}
          </button>
        )}
      </div>
    </ModalShell>
  );
}

type MergeModalProps = {
  open: boolean;
  targetId: string | null;
  sources: OpenTicketRow[];
  sourceId: string;
  busy: boolean;
  hasPermission: boolean;
  currentOutletId?: string | null;
  canTransferOutlets?: boolean;
  hasTransferPermission?: boolean;
  onSourceId: (id: string) => void;
  onClose: () => void;
  onMerged: () => void;
  onBusyChange?: (busy: boolean) => void;
};

export function MergeTablesModal({
  open,
  targetId,
  sources,
  sourceId,
  busy,
  onSourceId,
  onClose,
  onMerged,
  onBusyChange,
  hasPermission,
  currentOutletId,
  canTransferOutlets = false,
  hasTransferPermission = false,
}: MergeModalProps) {
  const t = useTranslations("newMode.ops");
  const tc = useTranslations("common");
  const approval = useManagerApproval();
  const [confirm, setConfirm] = useState(false);
  const [targetOutletId, setTargetOutletId] = useState(currentOutletId ?? "");
  const [foreignTickets, setForeignTickets] = useState<OpenTicketRow[]>([]);
  const [foreignTargetId, setForeignTargetId] = useState("");
  const canPickCrossOutlet = hasPermission || hasTransferPermission;
  const crossOutlet =
    canPickCrossOutlet &&
    Boolean(targetOutletId) &&
    Boolean(currentOutletId) &&
    targetOutletId !== currentOutletId;
  const mergeIntoForeign = crossOutlet && Boolean(foreignTargetId);
  const sourceChoices = crossOutlet && !mergeIntoForeign ? foreignTickets : sources;
  const target = sources.find((r) => r.id === targetId);
  const source = sourceChoices.find((r) => r.id === sourceId);
  const foreignTarget = foreignTickets.find((r) => r.id === foreignTargetId);
  const combined = mergeIntoForeign
    ? Number(foreignTarget?.totalAzn ?? 0) + Number(target?.totalAzn ?? 0)
    : Number(target?.totalAzn ?? 0) + Number(source?.totalAzn ?? 0);
  const showMergePreview = mergeIntoForeign ? Boolean(foreignTargetId && targetId) : Boolean(sourceId);

  const closeAll = useCallback(() => {
    setConfirm(false);
    onClose();
  }, [onClose]);

  useModalEscape(open, closeAll);

  return (
    <ModalShell open={open} onClose={closeAll} title={t("mergeTitle")} maxWidthClass="max-w-xl">
      <CrossOutletTransferFields
        enabled={canPickCrossOutlet}
        currentOutletId={currentOutletId}
        targetOutletId={targetOutletId}
        onTargetOutletId={(id) => {
          setTargetOutletId(id);
          onSourceId("");
          setForeignTargetId("");
          setConfirm(false);
        }}
        onForeignOpenTicketsLoaded={(rows) =>
          setForeignTickets(
            rows.map((r) => ({
              id: r.id,
              table: r.table ?? null,
              totalAzn: Number(r.totalAzn ?? 0),
              dayNo: undefined,
            })),
          )
        }
      />
      {crossOutlet ? (
        <label className="mt-2 block text-sm">
          {t("mergeForeignTarget")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1`}
            value={foreignTargetId}
            onChange={(e) => {
              setForeignTargetId(e.target.value);
              onSourceId(targetId ?? "");
              setConfirm(false);
            }}
          >
            <option value="">{t("mergePick")}</option>
            {foreignTickets.map((row) => (
              <option key={row.id} value={row.id}>
                {row.table?.code ?? "—"} #{row.dayNo ?? row.id.slice(0, 6)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded border p-2">
          <p className="text-xs uppercase text-[#7F8C8D]">{t("mergeTarget")}</p>
          <p className="font-semibold">
            {mergeIntoForeign
              ? (foreignTickets.find((r) => r.id === foreignTargetId)?.table?.code ?? "—")
              : `${target?.table?.code ?? "—"} · ${Number(target?.totalAzn ?? 0).toFixed(2)}`}
          </p>
        </div>
        <div className="rounded border p-2">
          <p className="text-xs uppercase text-[#7F8C8D]">{t("mergeSource")}</p>
          {mergeIntoForeign ? (
            <p className="mt-1 font-semibold">
              {target?.table?.code ?? "—"} · {Number(target?.totalAzn ?? 0).toFixed(2)}
            </p>
          ) : (
            <select
              className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
              value={sourceId}
              onChange={(e) => {
                onSourceId(e.target.value);
                setConfirm(false);
              }}
            >
              <option value="">{t("mergePick")}</option>
              {sourceChoices
                .filter((row) => row.id !== targetId)
                .map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.table?.code} #{row.dayNo} · {Number(row.totalAzn ?? 0).toFixed(2)}
                  </option>
                ))}
            </select>
          )}
        </div>
      </div>
      {showMergePreview ? (
        <p className="mt-3 text-sm tabular-nums">
          {t("mergePreviewTotal", { amount: combined.toFixed(2) })}
        </p>
      ) : null}
      {confirm && source?.table?.code ? (
        <p className="mt-2 text-sm text-[#C0392B]">{t("mergeFreeTable", { table: source.table.code })}</p>
      ) : null}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={closeAll}>
          {tc("cancel")}
        </button>
        {!confirm ? (
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={
              busy ||
              !targetId ||
              (mergeIntoForeign ? !foreignTargetId : !sourceId)
            }
            onClick={() => setConfirm(true)}
          >
            {t("stepNext")}
          </button>
        ) : (
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={
              busy ||
              !targetId ||
              (mergeIntoForeign ? !foreignTargetId : !sourceId)
            }
            onClick={() => {
              if (!targetId || (mergeIntoForeign ? !foreignTargetId : !sourceId)) return;
              const effectiveSourceId = mergeIntoForeign ? targetId : sourceId;
              const effectiveTargetId = mergeIntoForeign ? foreignTargetId : targetId;
              onBusyChange?.(true);
              void approval
                .runProtected({
                  operationType: crossOutlet ? "TRANSFER_OUTLET_MERGE" : "MERGE_TABLES",
                  operationLabel: t("mergeTitle"),
                  ticketId: crossOutlet && !mergeIntoForeign ? effectiveTargetId : effectiveSourceId,
                  hasPermission: crossOutlet ? hasTransferPermission : hasPermission,
                  queueParams: crossOutlet
                    ? mergeIntoForeign
                      ? { targetOutletId, targetTicketId: foreignTargetId }
                      : {
                          sourceTicketId: effectiveSourceId,
                          targetOutletId: currentOutletId,
                          targetTicketId: effectiveTargetId,
                        }
                    : { sourceTicketId: sourceId },
                  execute: async (confirmation?: ManagerConfirmation) => {
                    if (crossOutlet) {
                      await executeOutletTransferApi(effectiveSourceId, {
                        mode: "MERGE",
                        targetOutletId: mergeIntoForeign ? targetOutletId : currentOutletId!,
                        targetTicketId: effectiveTargetId,
                        managerConfirmation: confirmation,
                      });
                    } else {
                      await mergeTickets(targetId, sourceId, confirmation);
                    }
                    showSuccess(t("mergeOk"));
                    closeAll();
                    onMerged();
                  },
                  onQueued: () => {
                    closeAll();
                    onMerged();
                  },
                })
                .catch((err) => {
                  if (!(err instanceof FnbApiError)) showApiError(err, tc("failed"));
                })
                .finally(() => onBusyChange?.(false));
            }}
          >
            {t("mergeConfirm")}
          </button>
        )}
      </div>
    </ModalShell>
  );
}

type VoidModalProps = {
  open: boolean;
  ticketId: string | null;
  busy: boolean;
  hasPermission: boolean;
  onClose: () => void;
  onVoided: () => void;
  onBusyChange?: (busy: boolean) => void;
};

export function VoidTicketModal({
  open,
  ticketId,
  busy,
  onClose,
  onVoided,
  onBusyChange,
  hasPermission,
}: VoidModalProps) {
  const t = useTranslations("newMode.ops");
  const tc = useTranslations("common");
  const approval = useManagerApproval();
  const [reason, setReason] = useState("");
  const [totalAzn, setTotalAzn] = useState<number | null>(null);
  useModalEscape(open, onClose);

  useEffect(() => {
    if (!open || !ticketId) {
      setTotalAzn(null);
      return;
    }
    void fetch(`/api/tickets/${ticketId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.totalAzn != null) setTotalAzn(Number(d.totalAzn));
        else setTotalAzn(null);
      })
      .catch(() => setTotalAzn(null));
  }, [open, ticketId]);

  return (
    <ModalShell open={open} onClose={onClose} title={t("voidTitle")}>
      <p className="text-sm">{t("voidConfirm")}</p>
      {totalAzn != null ? (
        <p className="mt-1 text-sm font-semibold tabular-nums">
          {t("voidTotal", { amount: totalAzn.toFixed(2) })}
        </p>
      ) : null}
      <label className="mt-2 block text-sm">
        {t("voidReason")}
        <input
          className={`${MODAL_INPUT_CLASS} mt-1`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onClose}>
          {tc("cancel")}
        </button>
        <button
          type="button"
          disabled={busy || !ticketId || !reason.trim()}
          className="rounded-lg bg-[#C0392B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => {
            if (!ticketId || !reason.trim()) return;
            const reasonText = reason.trim();
            onBusyChange?.(true);
            void approval
              .runProtected({
                operationType: "VOID_CHECK",
                operationLabel: t("voidTitle"),
                ticketId,
                hasPermission,
                reason: reasonText,
                queueParams: { reason: reasonText },
                execute: async (confirmation?: ManagerConfirmation) => {
                  const res = await fetch(`/api/tickets/${ticketId}/void`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      reason: reasonText,
                      ...(confirmation ? { managerConfirmation: confirmation } : {}),
                    }),
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) throw new FnbApiError(res.status, data);
                  showSuccess(t("voidOk"));
                  setReason("");
                  onClose();
                  onVoided();
                },
                onQueued: () => {
                  setReason("");
                  onClose();
                  onVoided();
                },
              })
              .finally(() => onBusyChange?.(false));
          }}
        >
          {t("voidConfirmBtn")}
        </button>
      </div>
    </ModalShell>
  );
}

type DiscountModalProps = {
  open: boolean;
  ticketId: string | null;
  value: string;
  busy: boolean;
  hasPermission: boolean;
  onValue: (v: string) => void;
  onClose: () => void;
  onSaved: () => void;
  onBusyChange?: (busy: boolean) => void;
};

export function DiscountModal({
  open,
  ticketId,
  value,
  busy,
  onValue,
  onClose,
  onSaved,
  onBusyChange,
  hasPermission,
}: DiscountModalProps) {
  const t = useTranslations("newMode.ops");
  const tc = useTranslations("common");
  const approval = useManagerApproval();
  const [mode, setMode] = useState<"percent" | "amount">("percent");
  const [reason, setReason] = useState("");
  useModalEscape(open, onClose);
  return (
    <ModalShell open={open} onClose={onClose} title={t("discountTitle")}>
      <div className="flex gap-2 text-sm">
        <button
          type="button"
          className={mode === "percent" ? PRIMARY_BUTTON_CLASS : SECONDARY_BUTTON_CLASS}
          onClick={() => setMode("percent")}
        >
          {t("discountModePercent")}
        </button>
        <button
          type="button"
          className={mode === "amount" ? PRIMARY_BUTTON_CLASS : SECONDARY_BUTTON_CLASS}
          onClick={() => setMode("amount")}
        >
          {t("discountModeAmount")}
        </button>
      </div>
      <label className="mt-3 block text-sm">
        {mode === "percent" ? t("discountPct") : t("discountAmount")}
        <input
          className={`${MODAL_INPUT_CLASS} mt-1`}
          type="number"
          min={0}
          max={mode === "percent" ? 100 : undefined}
          step={mode === "amount" ? "0.01" : "1"}
          value={value}
          onChange={(e) => onValue(e.target.value)}
        />
      </label>
      <label className="mt-3 block text-sm">
        {t("discountReason")}
        <input
          className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onClose}>
          {tc("cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={busy || !ticketId}
          onClick={() => {
            if (!ticketId) return;
            const raw = Number(value);
            if (!Number.isFinite(raw) || raw <= 0) {
              showApiError({ error: t("discountInvalid") });
              return;
            }
            if (mode === "percent" && raw > 100) {
              showApiError({ error: t("discountInvalid") });
              return;
            }
            const body =
              mode === "percent"
                ? { discountPercent: raw, ...(reason.trim() ? { reason: reason.trim() } : {}) }
                : { discountAmountAzn: raw, ...(reason.trim() ? { reason: reason.trim() } : {}) };
            onBusyChange?.(true);
            void approval
              .runProtected({
                operationType: "DISCOUNT",
                operationLabel: t("discountTitle"),
                ticketId,
                hasPermission,
                reason: reason.trim() || undefined,
                queueParams: body,
                execute: async (confirmation?: ManagerConfirmation) => {
                  const res = await fetch(`/api/tickets/${ticketId}/discount`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      ...body,
                      ...(confirmation ? { managerConfirmation: confirmation } : {}),
                    }),
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) throw new FnbApiError(res.status, data);
                  showSuccess(t("discountOk"));
                  onClose();
                  onSaved();
                },
                onQueued: () => {
                  onClose();
                  onSaved();
                },
              })
              .finally(() => onBusyChange?.(false));
          }}
        >
          {tc("save")}
        </button>
      </div>
    </ModalShell>
  );
}

export async function fetchOpenTickets(outletId?: string): Promise<OpenTicketRow[]> {
  const suffix = outletId?.trim()
    ? `?outletId=${encodeURIComponent(outletId.trim())}`
    : "";
  const res = await fetch(`/api/tickets${suffix}`);
  const data = await res.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}

type TicketLinePick = {
  id: string;
  description: string;
  qty: number;
  unitPriceAzn: string | number;
  kitchenStatus?: string;
};

type FreeTablePick = { id: string; code: string; name?: string | null };

type MoveLinesModalProps = {
  open: boolean;
  ticketId: string | null;
  fromLabel?: string | null;
  lines: TicketLinePick[];
  targets: OpenTicketRow[];
  freeTables?: FreeTablePick[];
  initialSelected?: string[];
  busy: boolean;
  hasPermission?: boolean;
  hasTransferPermission?: boolean;
  currentOutletId?: string | null;
  canTransferOutlets?: boolean;
  onClose: () => void;
  onMoved: () => void;
  onBusyChange?: (busy: boolean) => void;
};

export function MoveLinesModal({
  open,
  ticketId,
  fromLabel,
  lines,
  targets,
  freeTables = [],
  initialSelected,
  busy,
  onClose,
  onMoved,
  onBusyChange,
  hasPermission = true,
  hasTransferPermission = false,
  currentOutletId,
  canTransferOutlets = false,
}: MoveLinesModalProps) {
  const t = useTranslations("newMode.ops");
  const tc = useTranslations("common");
  const approval = useManagerApproval();
  const [selected, setSelected] = useState<string[]>([]);
  const [targetTicketId, setTargetTicketId] = useState("");
  const [targetTableId, setTargetTableId] = useState("");
  const [targetOutletId, setTargetOutletId] = useState(currentOutletId ?? "");
  const [foreignTickets, setForeignTickets] = useState<OpenTicketRow[]>([]);
  const [foreignTables, setForeignTables] = useState<FreeTablePick[]>([]);
  useModalEscape(open, onClose);
  const live = lines.filter((l) => l.kitchenStatus !== "VOID");
  const canPickCrossOutlet = hasPermission || hasTransferPermission;
  const crossOutlet =
    canPickCrossOutlet &&
    Boolean(targetOutletId) &&
    Boolean(currentOutletId) &&
    targetOutletId !== currentOutletId;
  const ticketTargets = crossOutlet ? foreignTickets : targets;
  const tableChoices = crossOutlet ? foreignTables : freeTables;

  useEffect(() => {
    if (!open) return;
    setSelected(initialSelected?.length ? [...initialSelected] : []);
    setTargetTicketId("");
    setTargetTableId("");
    setTargetOutletId(currentOutletId ?? "");
  }, [open, initialSelected, currentOutletId]);

  const allSelected = live.length > 0 && selected.length === live.length;
  const toLabel =
    targetTableId
      ? tableChoices.find((tbl) => tbl.id === targetTableId)?.code ?? "—"
      : ticketTargets.find((r) => r.id === targetTicketId)?.table?.code ?? t("movePickTarget");

  return (
    <ModalShell open={open} onClose={onClose} title={t("moveLinesTitle")} maxWidthClass="max-w-lg">
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded border border-[#EBEDF0] p-2">
          <p className="text-xs font-semibold uppercase text-[#7F8C8D]">{t("moveFrom")}</p>
          <p className="font-bold">{fromLabel ?? "—"}</p>
        </div>
        <div className="rounded border border-[#EBEDF0] p-2">
          <p className="text-xs font-semibold uppercase text-[#7F8C8D]">{t("moveTo")}</p>
          <p className="font-bold">{toLabel}</p>
        </div>
      </div>
      <CrossOutletTransferFields
        enabled={canPickCrossOutlet}
        currentOutletId={currentOutletId}
        targetOutletId={targetOutletId}
        onTargetOutletId={(id) => {
          setTargetOutletId(id);
          setTargetTicketId("");
          setTargetTableId("");
        }}
        onForeignOpenTicketsLoaded={(rows) =>
          setForeignTickets(
            rows.map((r) => ({
              id: r.id,
              table: r.table ?? null,
              totalAzn: Number(r.totalAzn ?? 0),
            })),
          )
        }
        onForeignTablesLoaded={(rows) =>
          setForeignTables(
            rows
              .filter((r) => !r.openTicketId)
              .map((r) => ({ id: r.id, code: r.code, name: r.name })),
          )
        }
      />
      <label className="mt-3 block text-sm">
        {t("moveLinesTargetCheck")}
        <select
          className={`${MODAL_INPUT_CLASS} mt-1`}
          value={targetTicketId}
          onChange={(e) => {
            setTargetTicketId(e.target.value);
            if (e.target.value) setTargetTableId("");
          }}
        >
          <option value="">{t("mergePick")}</option>
          {ticketTargets.filter((r) => r.id !== ticketId).map((row) => (
            <option key={row.id} value={row.id}>
              {row.table?.code} #{row.dayNo}
            </option>
          ))}
        </select>
      </label>
      {tableChoices.length > 0 ? (
        <label className="mt-2 block text-sm">
          {t("moveLinesTargetTable")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1`}
            value={targetTableId}
            onChange={(e) => {
              setTargetTableId(e.target.value);
              if (e.target.value) setTargetTicketId("");
            }}
          >
            <option value="">{t("movePickTarget")}</option>
            {tableChoices.map((tbl) => (
              <option key={tbl.id} value={tbl.id}>
                {tbl.code}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {allSelected ? <p className="mt-2 text-xs text-[#C0392B]">{t("moveLinesAllWarning")}</p> : null}
      <ul className="mt-3 max-h-48 list-none space-y-1 overflow-y-auto p-0">
        {live.map((line) => (
          <li key={line.id}>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={selected.includes(line.id)}
                onChange={() =>
                  setSelected((prev) =>
                    prev.includes(line.id) ? prev.filter((id) => id !== line.id) : [...prev, line.id],
                  )
                }
              />
              <span>
                {line.qty}× {line.description}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onClose}>
          {tc("cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={
            busy ||
            !ticketId ||
            selected.length === 0 ||
            (!targetTicketId && !targetTableId)
          }
          onClick={() => {
            if (!ticketId || selected.length === 0) return;
            onBusyChange?.(true);
            const done = () => {
              showSuccess(t("moveLinesOk"));
              setSelected([]);
              onClose();
              onMoved();
            };
            if (!crossOutlet) {
              void batchMoveLines(ticketId, {
                lineIds: selected,
                ...(targetTicketId ? { targetTicketId } : { targetTableId }),
              })
                .then(done)
                .catch((err) => showApiError(err, tc("failed")))
                .finally(() => onBusyChange?.(false));
              return;
            }
            void approval
              .runProtected({
                operationType: "TRANSFER_OUTLET_LINES",
                operationLabel: t("moveLinesTitle"),
                ticketId,
                hasPermission: hasTransferPermission,
                queueParams: {
                  targetOutletId,
                  lineIds: selected,
                  ...(targetTicketId ? { targetTicketId } : { targetTableId }),
                },
                execute: async (confirmation?: ManagerConfirmation) => {
                  await executeOutletTransferApi(ticketId, {
                    mode: "LINES",
                    targetOutletId,
                    lineIds: selected,
                    targetTicketId: targetTicketId || undefined,
                    targetTableId: targetTableId || undefined,
                    managerConfirmation: confirmation,
                  });
                  done();
                },
                onQueued: () => {
                  onClose();
                  onMoved();
                },
              })
              .catch((err) => {
                if (!(err instanceof FnbApiError)) showApiError(err, tc("failed"));
              })
              .finally(() => onBusyChange?.(false));
          }}
        >
          {t("moveLinesConfirm")}
        </button>
      </div>
    </ModalShell>
  );
}

type IkramModalProps = {
  open: boolean;
  ticketId: string | null;
  lines: TicketLinePick[];
  busy: boolean;
  hasIkramPermission: boolean;
  hasVoidPermission: boolean;
  onClose: () => void;
  onDone: () => void;
  onBusyChange?: (busy: boolean) => void;
};

export function IkramZayiModal({
  open,
  ticketId,
  lines,
  busy,
  onClose,
  onDone,
  onBusyChange,
  hasIkramPermission,
  hasVoidPermission,
}: IkramModalProps) {
  const t = useTranslations("newMode.ops");
  const tc = useTranslations("common");
  const locale = useLocale();
  const approval = useManagerApproval();
  const [op, setOp] = useState<"IKRAM" | "ZAY">("IKRAM");
  const [selected, setSelected] = useState<string[]>([]);
  const [reasons, setReasons] = useState<
    Array<{ id: string; kind: string; labelAz: string; labelRu: string; labelEn: string }>
  >([]);
  const [reasonId, setReasonId] = useState("");
  useModalEscape(open, onClose);

  useEffect(() => {
    if (!open) return;
    void fetch("/api/catalog/snapshot")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const list = Array.isArray(d?.reasons) ? d.reasons : [];
        setReasons(list);
        const first = list.find((row: { kind: string }) => row.kind === "IKRAM") ?? list[0];
        if (first?.id) setReasonId(first.id);
      })
      .catch(() => undefined);
  }, [open]);

  const live = lines.filter((l) => l.kitchenStatus !== "VOID");
  const opReasons = reasons.filter((r) => r.kind === op);

  function reasonLabel(row: { labelAz: string; labelRu: string; labelEn: string }): string {
    if (locale === "ru") return row.labelRu || row.labelAz;
    if (locale === "en") return row.labelEn || row.labelAz;
    return row.labelAz;
  }

  async function applyBatch() {
    if (!ticketId || selected.length === 0 || !reasonId) return;
    const operationType = op === "IKRAM" ? "IKRAM" : "ZAYI";
    const hasPermission = op === "IKRAM" ? hasIkramPermission : hasVoidPermission;
    const operationLabel = op === "IKRAM" ? t("ikramLabel") : t("zayiLabel");
    onBusyChange?.(true);
    try {
      await approval.runProtected({
        operationType,
        operationLabel,
        ticketId,
        hasPermission,
        queueParams: { lineIds: selected, reasonId },
        execute: async (confirmation?: ManagerConfirmation) => {
          await batchLineOp(ticketId, {
            ...(confirmation ? { managerConfirmation: confirmation } : {}),
            items: selected.map((lineId) => ({ lineId, op, reasonId })),
          });
          showSuccess(t("ikramZayiOk"));
          setSelected([]);
          onClose();
          onDone();
        },
        onQueued: () => {
          setSelected([]);
          onClose();
          onDone();
        },
        onSuccess: () => undefined,
      });
    } finally {
      onBusyChange?.(false);
    }
  }

  return (
    <>
      <ModalShell open={open} onClose={onClose} title={t("ikramZayiTitle")} maxWidthClass="max-w-lg">
        <div className="flex gap-2">
          {(["IKRAM", "ZAY"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                op === kind ? "bg-[#2980B9] text-white" : "bg-[#F4F6F7]"
              }`}
              onClick={() => {
                setOp(kind);
                const pick = reasons.find((r) => r.kind === kind);
                if (pick) setReasonId(pick.id);
              }}
            >
              {kind === "IKRAM" ? t("ikramLabel") : t("zayiLabel")}
            </button>
          ))}
        </div>
        <label className="mt-3 block text-sm">
          {t("ikramReason")}
          <select
            className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
            value={reasonId}
            onChange={(e) => setReasonId(e.target.value)}
          >
            {opReasons.map((r) => (
              <option key={r.id} value={r.id}>
                {reasonLabel(r)}
              </option>
            ))}
          </select>
        </label>
        <ul className="mt-3 max-h-40 list-none space-y-1 overflow-y-auto p-0">
          {live.map((line) => (
            <li key={line.id}>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className={MODAL_CHECKBOX_CLASS}
                  checked={selected.includes(line.id)}
                  onChange={() =>
                    setSelected((prev) =>
                      prev.includes(line.id) ? prev.filter((id) => id !== line.id) : [...prev, line.id],
                    )
                  }
                />
                <span>
                  {line.qty}× {line.description}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onClose}>
            {tc("cancel")}
          </button>
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            disabled={busy || !ticketId || selected.length === 0 || !reasonId}
            onClick={() => void applyBatch()}
          >
            {t("ikramZayiConfirm")}
          </button>
        </div>
      </ModalShell>
    </>
  );
}