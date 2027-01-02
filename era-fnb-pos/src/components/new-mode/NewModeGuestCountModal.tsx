"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  ModalShell,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";

type Props = {
  open: boolean;
  tableLabel: string;
  mode: "open" | "edit";
  busy?: boolean;
  onClose: () => void;
  onConfirm: (covers: number) => void;
};

export default function NewModeGuestCountModal({
  open,
  tableLabel,
  mode,
  busy,
  onClose,
  onConfirm,
}: Props) {
  const t = useTranslations("elektra");
  const tc = useTranslations("common");
  const [customGuests, setCustomGuests] = useState("9");

  useEffect(() => {
    if (open) setCustomGuests("9");
  }, [open]);

  const title = t("guestPick", { table: tableLabel });
  const primaryLabel = mode === "edit" ? tc("save") : t("startTable");

  function pick(count: number) {
    onConfirm(count);
  }

  function pickCustom() {
    pick(Math.max(1, Number(customGuests) || 1));
  }

  return (
    <ModalShell open={open} onClose={onClose} title={title} maxWidthClass="max-w-md">
      <div className="grid grid-cols-4 gap-2">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((count) => (
          <button
            key={count}
            type="button"
            className="h-12 rounded-lg bg-[#EAF3FB] text-base font-semibold text-[#2980B9] hover:bg-[#D4E6F1]"
            disabled={busy}
            onClick={() => pick(count)}
          >
            {count}
          </button>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <input
          className={`${MODAL_INPUT_CLASS} flex-1`}
          type="number"
          min={1}
          value={customGuests}
          onChange={(e) => setCustomGuests(e.target.value)}
          aria-label={t("customGuests")}
          disabled={busy}
        />
        <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy} onClick={pickCustom}>
          {primaryLabel}
        </button>
      </div>
      <div className="mt-6 flex justify-end">
        <button type="button" className={SECONDARY_BUTTON_CLASS} disabled={busy} onClick={onClose}>
          {tc("cancel")}
        </button>
      </div>
    </ModalShell>
  );
}