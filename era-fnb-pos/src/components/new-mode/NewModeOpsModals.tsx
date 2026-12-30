"use client";

import {
  ModalShell,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { useTranslations } from "next-intl";
import { mergeTickets } from "@/lib/api/tickets";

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
  busy: boolean;
  onClose: () => void;
  onMoved: () => void;
};

export function MoveTableModal({ open, tables, ticketId, busy, onClose, onMoved }: MoveTableModalProps) {
  const t = useTranslations("newMode.ops");
  const tc = useTranslations("common");
  return (
    <ModalShell open={open} onClose={onClose} title={t("moveTableTitle")}>
      <p className="mb-2 text-sm">{t("movePickTarget")}</p>
      <div className="grid max-h-64 grid-cols-3 gap-2 overflow-y-auto">
        {tables
          .filter((tbl) => !tbl.currentTicketId)
          .map((tbl) => (
            <button
              key={tbl.id}
              type="button"
              disabled={busy || !ticketId}
              className="rounded border px-2 py-3 text-sm font-semibold hover:border-[#2980B9] disabled:opacity-50"
              onClick={() => {
                if (!ticketId) return;
                void fetch(`/api/tickets/${ticketId}/move`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ tableId: tbl.id }),
                }).then(async (res) => {
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) {
                    showApiError(data, tc("failed"));
                    return;
                  }
                  showSuccess(t("moveOk"));
                  onClose();
                  onMoved();
                });
              }}
            >
              {tbl.code}
            </button>
          ))}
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
  onSourceId: (id: string) => void;
  onClose: () => void;
  onMerged: () => void;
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
}: MergeModalProps) {
  const t = useTranslations("newMode.ops");
  const tc = useTranslations("common");
  return (
    <ModalShell open={open} onClose={onClose} title={t("mergeTitle")}>
      <label className="text-sm">
        {t("mergeSource")}
        <select className={`${MODAL_INPUT_CLASS} mt-1`} value={sourceId} onChange={(e) => onSourceId(e.target.value)}>
          <option value="">{t("mergePick")}</option>
          {sources
            .filter((row) => row.id !== targetId)
            .map((row) => (
              <option key={row.id} value={row.id}>
                {row.table?.code} #{row.dayNo}
              </option>
            ))}
        </select>
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onClose}>
          {tc("cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={busy || !targetId || !sourceId}
          onClick={() => {
            if (!targetId || !sourceId) return;
            void mergeTickets(targetId, sourceId)
              .then(() => {
                showSuccess(t("mergeOk"));
                onClose();
                onMerged();
              })
              .catch((err) => showApiError(err, tc("failed")));
          }}
        >
          {t("mergeConfirm")}
        </button>
      </div>
    </ModalShell>
  );
}

type VoidModalProps = {
  open: boolean;
  ticketId: string | null;
  busy: boolean;
  onClose: () => void;
  onVoided: () => void;
};

export function VoidTicketModal({ open, ticketId, busy, onClose, onVoided }: VoidModalProps) {
  const t = useTranslations("newMode.ops");
  const tc = useTranslations("common");
  return (
    <ModalShell open={open} onClose={onClose} title={t("voidTitle")}>
      <p className="text-sm">{t("voidConfirm")}</p>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={onClose}>
          {tc("cancel")}
        </button>
        <button
          type="button"
          disabled={busy || !ticketId}
          className="rounded-lg bg-[#C0392B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => {
            if (!ticketId) return;
            void fetch(`/api/tickets/${ticketId}/void`, { method: "POST" }).then(async (res) => {
              const data = await res.json().catch(() => ({}));
              if (!res.ok) {
                showApiError(data, tc("failed"));
                return;
              }
              showSuccess(t("voidOk"));
              onClose();
              onVoided();
            });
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
  onValue: (v: string) => void;
  onClose: () => void;
  onSaved: () => void;
};

export function DiscountModal({
  open,
  ticketId,
  value,
  busy,
  onValue,
  onClose,
  onSaved,
}: DiscountModalProps) {
  const t = useTranslations("newMode.ops");
  const tc = useTranslations("common");
  return (
    <ModalShell open={open} onClose={onClose} title={t("discountTitle")}>
      <label className="text-sm">
        {t("discountPct")}
        <input
          className={`${MODAL_INPUT_CLASS} mt-1`}
          type="number"
          min={0}
          max={100}
          value={value}
          onChange={(e) => onValue(e.target.value)}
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
            if (!Number.isFinite(raw) || raw < 0 || raw > 100) {
              showApiError({ error: t("discountInvalid") });
              return;
            }
            void fetch(`/api/tickets/${ticketId}/discount`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ discountPercent: raw }),
            }).then(async (res) => {
              const data = await res.json().catch(() => ({}));
              if (!res.ok) {
                showApiError(data, tc("failed"));
                return;
              }
              showSuccess(t("discountOk"));
              onClose();
              onSaved();
            });
          }}
        >
          {tc("save")}
        </button>
      </div>
    </ModalShell>
  );
}

export async function fetchOpenTickets(): Promise<OpenTicketRow[]> {
  const res = await fetch("/api/tickets");
  const data = await res.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}