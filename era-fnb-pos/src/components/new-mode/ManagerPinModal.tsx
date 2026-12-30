"use client";

import { useState } from "react";
import {
  ModalShell,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";
import { useTranslations } from "next-intl";

type Props = {
  open: boolean;
  title?: string;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (pin: string) => void | Promise<void>;
};

export default function ManagerPinModal({ open, title, busy, onClose, onSubmit }: Props) {
  const t = useTranslations("fnb");
  const tc = useTranslations("common");
  const [pin, setPin] = useState("");

  return (
    <ModalShell
      open={open}
      onClose={() => {
        setPin("");
        onClose();
      }}
      title={title ?? t("managerPinPrompt")}
      maxWidthClass="max-w-sm"
    >
      <label className="text-sm">
        {t("managerPinPrompt")}
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          className={`${MODAL_INPUT_CLASS} mt-1 w-full`}
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && pin.trim().length >= 4 && !busy) {
              void onSubmit(pin.trim());
            }
          }}
        />
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          disabled={busy}
          onClick={() => {
            setPin("");
            onClose();
          }}
        >
          {tc("cancel")}
        </button>
        <button
          type="button"
          className={PRIMARY_BUTTON_CLASS}
          disabled={busy || pin.trim().length < 4}
          onClick={() => void onSubmit(pin.trim())}
        >
          {tc("confirm", { defaultValue: "OK" })}
        </button>
      </div>
    </ModalShell>
  );
}