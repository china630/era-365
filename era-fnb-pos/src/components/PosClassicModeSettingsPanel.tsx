"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { MODAL_CHECKBOX_CLASS } from "@era/satellite-kit/ui";
import {
  readManagerSessionClassicEnabled,
  writeManagerSessionClassic,
} from "@/lib/pos-ui-mode";

export default function PosClassicModeSettingsPanel() {
  const t = useTranslations("admin.settings.posUiMode");
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    setEnabled(readManagerSessionClassicEnabled());
  }, []);

  return (
    <section id="pos-ui-mode" className="rounded-lg border border-[#D5DADF] bg-white p-4">
      <h2 className="text-base font-semibold">{t("title")}</h2>
      <p className="mt-1 text-sm text-[#7F8C8D]">{t("hint")}</p>
      <label className="mt-3 flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className={MODAL_CHECKBOX_CLASS}
          checked={enabled}
          onChange={(e) => {
            const next = e.target.checked;
            setEnabled(next);
            writeManagerSessionClassic(next);
          }}
        />
        {t("classicSession")}
      </label>
    </section>
  );
}