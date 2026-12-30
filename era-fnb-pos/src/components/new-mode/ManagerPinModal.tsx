"use client";

import { useEffect, useState } from "react";
import {
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { useTranslations } from "next-intl";
import PinPad from "@/components/access-card/PinPad";

const PIN_FAIL_LIMIT = 5;

function PinMask({ pin, label }: { pin: string; label: string }) {
  return (
    <div
      className="mt-3 flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#D5DADF] bg-[#F8F9FA] px-3 font-mono text-lg tracking-widest"
      aria-label={label}
    >
      {pin.length === 0 ? "••••" : "•".repeat(pin.length)}
    </div>
  );
}

type Props = {
  open: boolean;
  title?: string;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (pin: string) => void | Promise<void>;
};

export default function ManagerPinModal({ open, title, busy, onClose, onSubmit }: Props) {
  const t = useTranslations("newMode.managerPin");
  const tc = useTranslations("common");
  const [pin, setPin] = useState("");
  const [failCount, setFailCount] = useState(0);
  const [showInvalid, setShowInvalid] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPin("");
    setFailCount(0);
    setShowInvalid(false);
  }, [open]);

  async function submit() {
    if (pin.trim().length < 4 || busy) return;
    setShowInvalid(false);
    try {
      await onSubmit(pin.trim());
      setPin("");
      setFailCount(0);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "PIN_LOCKED") {
        setPin("");
        showApiError({ error: t("tooManyAttempts") });
        onClose();
        return;
      }
      const nextFails = failCount + 1;
      setFailCount(nextFails);
      setPin("");
      setShowInvalid(true);
      if (nextFails >= PIN_FAIL_LIMIT) {
        showApiError({ error: t("tooManyAttempts") });
        onClose();
      }
    }
  }

  return (
    <ModalShell
      open={open}
      onClose={() => {
        setPin("");
        setFailCount(0);
        setShowInvalid(false);
        onClose();
      }}
      title={title ?? t("title")}
      maxWidthClass="max-w-sm"
    >
      <p className="text-sm text-[#34495E]">{t("prompt")}</p>
      <PinMask pin={pin} label={t("masked")} />
      {showInvalid ? (
        <p className="mt-2 text-sm text-[#C0392B]" role="alert">
          {t("invalidPin")}
        </p>
      ) : null}
      {failCount > 0 && failCount < PIN_FAIL_LIMIT ? (
        <p className="mt-1 text-xs text-[#7F8C8D]">
          {t("attemptsLeft", { left: PIN_FAIL_LIMIT - failCount })}
        </p>
      ) : null}
      <div className="mt-3">
        <PinPad value={pin} onChange={setPin} disabled={busy} maxLength={8} />
      </div>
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
          onClick={() => void submit()}
        >
          {tc("confirm")}
        </button>
      </div>
    </ModalShell>
  );
}