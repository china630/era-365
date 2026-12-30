"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Printer } from "lucide-react";
import { useOpsNavProfile } from "@era/satellite-kit/ui";
import { canShowNewModePrintQueue } from "@/lib/new-mode/kitchen-print-menu";

type Props = {
  me: { role?: string; permissions?: string[]; pin?: boolean } | null;
  onOpenQueue: () => void;
};

type StatusPayload = {
  waitingCount: number;
  errorCount: number;
  tone: "normal" | "waiting" | "error";
};

export default function NewModePrinterStatus({ me, onOpenQueue }: Props) {
  const t = useTranslations("newMode.printerStatus");
  const { profile, status: navStatus } = useOpsNavProfile();
  const navProfile = navStatus === "ready" ? profile : null;
  const [status, setStatus] = useState<StatusPayload | null>(null);

  const visible = canShowNewModePrintQueue(me, navProfile);

  const load = useCallback(async () => {
    const res = await fetch("/api/print-jobs/status");
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) return;
    setStatus(data as StatusPayload);
  }, []);

  useEffect(() => {
    if (!visible) return;
    void load();
    const id = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(id);
  }, [load, visible]);

  if (!visible) return null;

  const tone = status?.tone ?? "normal";
  const count =
    tone === "error"
      ? status?.errorCount ?? 0
      : tone === "waiting"
        ? status?.waitingCount ?? 0
        : 0;
  const badgeClass =
    tone === "error"
      ? "bg-[#E74C3C] text-white"
      : tone === "waiting"
        ? "bg-[#F39C12] text-white"
        : "bg-[#EBEDF0] text-[#7F8C8D]";

  return (
    <button
      type="button"
      className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-[#D5DADF] bg-white"
      aria-label={t("aria")}
      title={t(`tone_${tone}`)}
      onClick={onOpenQueue}
    >
      <Printer className="h-5 w-5 text-[#34495E]" />
      {count > 0 ? (
        <span
          className={`absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[0.625rem] font-bold ${badgeClass}`}
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </button>
  );
}