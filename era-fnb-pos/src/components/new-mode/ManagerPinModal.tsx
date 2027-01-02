"use client";

import { useEffect, useState } from "react";
import {
  ModalShell,
  MODAL_INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import { useTranslations } from "next-intl";
import PinPad from "@/components/access-card/PinPad";
import { useAccessCardWedge } from "@/components/access-card/useAccessCardWedge";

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

export type ManagerPinSubmit =
  | string
  | { login: string; pin: string }
  | { card: string; pin: string };

type Props = {
  open: boolean;
  title?: string;
  busy?: boolean;
  requireLogin?: boolean;
  requireCard?: boolean;
  onClose: () => void;
  onSubmit: (value: ManagerPinSubmit) => void | Promise<void>;
};

export default function ManagerPinModal({
  open,
  title,
  busy,
  requireLogin = true,
  requireCard = false,
  onClose,
  onSubmit,
}: Props) {
  const t = useTranslations("newMode.managerPin");
  const tc = useTranslations("common");
  const [login, setLogin] = useState("");
  const [pin, setPin] = useState("");
  const [pendingCard, setPendingCard] = useState("");
  const [failCount, setFailCount] = useState(0);
  const [showInvalid, setShowInvalid] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLogin("");
    setPin("");
    setPendingCard("");
    setFailCount(0);
    setShowInvalid(false);
  }, [open]);

  useAccessCardWedge({
    enabled: open && requireCard,
    mode: "always",
    onCard: (payload) => {
      setPendingCard(payload);
      setPin("");
      setShowInvalid(false);
    },
  });

  async function submit() {
    if (pin.trim().length < 4 || busy) return;
    if (requireLogin && login.trim().length < 1) return;
    if (requireCard && pendingCard.length < 4) return;
    setShowInvalid(false);
    try {
      if (requireCard) {
        await onSubmit({ card: pendingCard, pin: pin.trim() });
      } else if (requireLogin) {
        await onSubmit({ login: login.trim(), pin: pin.trim() });
      } else {
        await onSubmit(pin.trim());
      }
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
        setLogin("");
        setPin("");
        setFailCount(0);
        setShowInvalid(false);
        onClose();
      }}
      title={title ?? t("title")}
      maxWidthClass="max-w-sm"
    >
      {requireCard ? (
        <p className="text-sm text-[#2980B9]" data-testid="manager-card-ready">
          {pendingCard ? t("cardCaptured") : t("cardSwipePrompt")}
        </p>
      ) : null}
      {requireLogin ? (
        <label className="block text-sm text-[#34495E]">
          {t("loginLabel")}
          <input
            className={`${MODAL_INPUT_CLASS} mt-1`}
            value={login}
            disabled={busy}
            autoComplete="username"
            onChange={(e) => setLogin(e.target.value)}
          />
        </label>
      ) : (
        <p className="text-sm text-[#34495E]">{t("prompt")}</p>
      )}
      {requireLogin ? <p className="mt-2 text-sm text-[#34495E]">{t("prompt")}</p> : null}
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
          disabled={
            busy ||
            pin.trim().length < 4 ||
            (requireLogin && login.trim().length < 1) ||
            (requireCard && pendingCard.length < 4)
          }
          onClick={() => void submit()}
        >
          {tc("confirm")}
        </button>
      </div>
    </ModalShell>
  );
}