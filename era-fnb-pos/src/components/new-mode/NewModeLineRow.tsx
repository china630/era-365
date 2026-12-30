"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { showApiError, showSuccess } from "@era/satellite-kit/ui";
import { lineOp, moveTicketLine } from "@/lib/api/tickets";
import type { OpenTicketRow } from "@/components/new-mode/NewModeOpsModals";

export type OrderLine = {
  id: string;
  description: string;
  qty: number;
  unitPriceAzn: string | number;
  kitchenStatus?: string;
  lineOp?: string;
  menuItemId?: string | null;
};

type ReasonRow = { id: string; kind: string; labelAz: string; labelRu: string; labelEn: string };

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
};

function reasonLabel(row: ReasonRow, locale: string): string {
  if (locale === "ru") return row.labelRu || row.labelAz;
  if (locale === "en") return row.labelEn || row.labelAz;
  return row.labelAz;
}

export default function NewModeLineRow({
  line,
  azn,
  locale,
  readOnly,
  canVoid,
  canIkram,
  reasons,
  openTickets,
  ticketId,
  onReload,
  onQty,
}: Props) {
  const t = useTranslations("newMode.lines");
  const tc = useTranslations("common");
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const fired = Boolean(line.kitchenStatus && line.kitchenStatus !== "NEW");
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

  async function runOp(op: "VOID" | "IKRAM" | "ZAY", kind: string) {
    if (busy) return;
    const reason = reasons.find((r) => r.kind === kind);
    if (!reason) {
      showApiError({ error: t("reasonMissing") });
      return;
    }
    setBusy(true);
    setMenuOpen(false);
    try {
      await lineOp(ticketId, line.id, { op, reasonId: reason.id });
      showSuccess(t("opOk"));
      onReload();
    } catch (err) {
      showApiError(err as { error?: string }, tc("failed"));
    } finally {
      setBusy(false);
    }
  }

  async function moveLine() {
    const targets = openTickets.filter((r) => r.id !== ticketId);
    if (targets.length === 0) {
      showApiError({ error: t("moveNoTarget") });
      return;
    }
    const prompt = targets
      .map((c, i) => `${i + 1}) ${c.table?.code ?? "—"} #${c.dayNo ?? c.id.slice(0, 6)}`)
      .join("\n");
    const raw = window.prompt(`${t("moveLinePick")}\n${prompt}`);
    const idx = Number(raw) - 1;
    if (!Number.isFinite(idx) || idx < 0 || idx >= targets.length) return;
    const pick = targets[idx]!;
    if (busy) return;
    setBusy(true);
    setMenuOpen(false);
    try {
      await moveTicketLine(ticketId, line.id, pick.id);
      showSuccess(t("moveOk"));
      onReload();
    } catch (err) {
      showApiError(err as { error?: string }, tc("failed"));
    } finally {
      setBusy(false);
    }
  }

  async function repeatLine() {
    if (busy || readOnly) return;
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
        {opTag ? (
          <span className="ml-1 rounded bg-[#F9E79F] px-1 text-[0.625rem] font-semibold text-[#7D6608]">
            {opTag}
          </span>
        ) : null}
      </span>
      {!readOnly && onQty && !fired ? (
        <>
          <button type="button" className="h-7 w-7 rounded border" disabled={busy} onClick={() => void onQty(line, Math.max(0, line.qty - 1))}>
            −
          </button>
          <span className="w-5 text-center tabular-nums">{line.qty}</span>
          <button type="button" className="h-7 w-7 rounded border" disabled={busy} onClick={() => void onQty(line, line.qty + 1)}>
            +
          </button>
        </>
      ) : (
        <span className="w-8 text-center tabular-nums">{line.qty}</span>
      )}
      <span className="w-14 text-right text-xs tabular-nums">
        {(line.qty * Number(line.unitPriceAzn)).toFixed(2)} {azn}
      </span>
      <button
        type="button"
        className="flex h-7 w-7 items-center justify-center rounded border text-[#34495E]"
        aria-label={t("lineMenu")}
        disabled={busy}
        onClick={() => setMenuOpen((v) => !v)}
      >
        ⋮
      </button>
      {menuOpen ? (
        <ul className="absolute right-0 top-full z-30 m-0 min-w-[10rem] list-none rounded-lg border border-[#D5DADF] bg-white p-1 shadow-lg">
          <li>
            <button type="button" className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-[#F4F6F7]" onClick={() => void moveLine()}>
              {t("moveLine")}
            </button>
          </li>
          {canIkram ? (
            <li>
              <button type="button" className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-[#F4F6F7]" onClick={() => void runOp("IKRAM", "IKRAM")}>
                {t("ikram")}
              </button>
            </li>
          ) : null}
          {canIkram ? (
            <li>
              <button type="button" className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-[#F4F6F7]" onClick={() => void runOp("ZAY", "ZAY")}>
                {t("zayi")}
              </button>
            </li>
          ) : null}
          {canVoid && (!fired || canVoid) ? (
            <li>
              <button type="button" className="w-full rounded px-2 py-1.5 text-left text-xs text-[#C0392B] hover:bg-[#FADBD8]" onClick={() => void runOp("VOID", "VOID")}>
                {t("voidLine")}
              </button>
            </li>
          ) : null}
          <li>
            <button type="button" className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-[#F4F6F7]" onClick={() => void repeatLine()}>
              {t("repeat")}
            </button>
          </li>
        </ul>
      ) : null}
    </div>
  );
}