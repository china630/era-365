"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { readPosUiMode, writePosUiMode, type PosUiMode } from "@/lib/pos-ui-mode";

export function usePosUiMode(): [PosUiMode, (mode: PosUiMode) => void] {
  const [mode, setMode] = useState<PosUiMode>("elektra");
  useEffect(() => {
    const sync = () => setMode(readPosUiMode());
    sync();
    window.addEventListener("era-fnb-ui-mode", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("era-fnb-ui-mode", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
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
