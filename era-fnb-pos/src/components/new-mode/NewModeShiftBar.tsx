"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { bakuTimeLabel } from "@era/satellite-kit/time";
import { ModalShell, PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from "@era/satellite-kit/ui";
import PosShiftPanel from "@/components/PosShiftPanel";

type ShiftSnap = {
  id?: string;
  status?: string;
  openedAt?: string;
  stale?: boolean;
  mayClose?: boolean;
  maySales?: boolean;
};

type Props = {
  canOpenShiftPanel: boolean;
  mayClose: boolean;
  maySales: boolean;
  onShiftChange?: () => void;
};

export default function NewModeShiftBar({
  canOpenShiftPanel,
  mayClose,
  maySales,
  onShiftChange,
}: Props) {
  const t = useTranslations("newMode.shift");
  const tf = useTranslations("floor");
  const [snap, setSnap] = useState<ShiftSnap | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [zPrompt, setZPrompt] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/shifts/open");
    const data = await res.json().catch(() => null);
    if (!res.ok || data?.status === "NONE" || !data?.id) {
      setSnap({ status: "NONE", stale: false, mayClose, maySales });
      return;
    }
    setSnap({
      id: data.id,
      status: data.status,
      openedAt: data.openedAt,
      stale: data.stale === true,
      mayClose: data.mayClose === true,
      maySales: data.maySales === true,
    });
  }, [mayClose, maySales]);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    const openPanel = () => {
      if (canOpenShiftPanel) setPanelOpen(true);
    };
    const openZ = () => setZPrompt(true);
    window.addEventListener("era-fnb-shift-refresh", refresh);
    window.addEventListener("era-fnb-open-cash-panel", openPanel);
    window.addEventListener("era-fnb-open-z-report", openZ);
    return () => {
      window.removeEventListener("era-fnb-shift-refresh", refresh);
      window.removeEventListener("era-fnb-open-cash-panel", openPanel);
      window.removeEventListener("era-fnb-open-z-report", openZ);
    };
  }, [canOpenShiftPanel, load]);

  const stale = snap?.stale === true;
  const open = Boolean(snap?.id && snap.status !== "NONE");
  const openedLabel = stale
    ? tf("shiftStaleCashier")
    : open && snap?.openedAt
      ? t("openSince", { time: bakuTimeLabel(snap.openedAt) })
      : t("closed");

  const dotClass = stale
    ? "bg-[#C0392B]"
    : open
      ? "bg-[#1E8449]"
      : "bg-[#95A5A6]";

  const indicator = (
    <button
      type="button"
      disabled={!canOpenShiftPanel}
      title={!canOpenShiftPanel ? t("panelDenied") : openedLabel}
      className={`inline-flex max-w-[11rem] items-center gap-1.5 truncate rounded-full px-2.5 py-1 text-xs font-medium ${
        canOpenShiftPanel ? "cursor-pointer bg-[#F4F6F7]" : "bg-[#F4F6F7] opacity-80"
      }`}
      onClick={() => {
        if (canOpenShiftPanel) setPanelOpen(true);
      }}
    >
      <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} aria-hidden />
      <span className="truncate">{openedLabel}</span>
    </button>
  );

  return (
    <>
      <div className="flex items-center gap-1">
        {maySales ? (
          <button
            type="button"
            className="h-9 rounded-lg border border-[#D5DADF] bg-white px-2 text-xs font-bold"
            onClick={() => window.open("/reports/x", "_blank", "noopener,noreferrer")}
          >
            {t("xReport")}
          </button>
        ) : null}
        {mayClose && stale ? (
          <button
            type="button"
            className="h-9 rounded-lg bg-[#C0392B] px-2 text-xs font-bold text-white"
            onClick={() => setZPrompt(true)}
          >
            {t("zReport")}
          </button>
        ) : mayClose && open ? (
          <button
            type="button"
            className="h-9 rounded-lg border border-[#C0392B] px-2 text-xs font-bold text-[#C0392B]"
            onClick={() => setPanelOpen(true)}
          >
            {t("zReport")}
          </button>
        ) : null}
        {indicator}
      </div>

      <ModalShell open={panelOpen} onClose={() => setPanelOpen(false)} title={t("cashPanel")} maxWidthClass="max-w-2xl">
        <PosShiftPanel />
      </ModalShell>

      <ModalShell open={zPrompt} onClose={() => setZPrompt(false)} title={t("zStaleTitle")} maxWidthClass="max-w-md">
        <p className="text-sm">{tf("shiftStaleCashier")}</p>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => setZPrompt(false)}>
            {t("cancel")}
          </button>
          <button
            type="button"
            className={PRIMARY_BUTTON_CLASS}
            onClick={() => {
              setZPrompt(false);
              setPanelOpen(true);
            }}
          >
            {t("zReport")}
          </button>
        </div>
      </ModalShell>
    </>
  );
}