"use client";

import { useTranslations } from "next-intl";
import FloorPanel from "@/components/FloorPanel";
import ElektraPos from "@/components/elektra/ElektraPos";
import { usePosUiMode } from "@/components/PosUiModeToggle";

export default function FloorWorkspace() {
  const t = useTranslations("floor");
  const [mode] = usePosUiMode();
  if (mode === "classic") {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:overflow-hidden">
        <h1 className="mb-3 shrink-0 text-xl font-semibold">{t("title")}</h1>
        <FloorPanel />
      </div>
    );
  }
  return <ElektraPos />;
}
