"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  readEffectivePosUiMode,
  writePosUiMode,
  type PosUiMode,
} from "@/lib/pos-ui-mode";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { fnbCan } from "@/lib/auth/permission-check";

export function usePosUiMode(me?: { permissions?: string[] } | null): [PosUiMode, (mode: PosUiMode) => void] {
  const isManager = fnbCan(me ?? null, PERMISSIONS.SCREEN_ADMIN_SETTINGS);
  const [mode, setMode] = useState<PosUiMode>("elektra");
  useEffect(() => {
    const sync = () => setMode(readEffectivePosUiMode(isManager));
    sync();
    window.addEventListener("era-fnb-ui-mode", sync);
    window.addEventListener("storage", sync);
    window.addEventListener("era-fnb-staff-switch", sync);
    return () => {
      window.removeEventListener("era-fnb-ui-mode", sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("era-fnb-staff-switch", sync);
    };
  }, [isManager]);
  return [
    mode,
    (next) => {
      writePosUiMode(next);
      setMode(next);
    },
  ];
}

export default function PosUiModeToggle({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("elektra");
  const [mode, setMode] = usePosUiMode();
  const next = mode === "elektra" ? "classic" : "elektra";
  return (
    <button
      type="button"
      className={`inline-flex items-center rounded-lg border border-[#D5DADF] bg-white px-2.5 font-semibold text-[#34495E] shadow-sm hover:border-[#2980B9] ${
        compact ? "h-8 text-xs" : "h-9 text-[0.8125rem]"
      }`}
      onClick={() => setMode(next)}
      title={mode === "elektra" ? t("switchClassic") : t("switchElektra")}
    >
      {mode === "elektra" ? t("modeElektra") : t("modeClassic")}
    </button>
  );
}
