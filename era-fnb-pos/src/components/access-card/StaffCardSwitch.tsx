"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  AUTH_FIELD_LABEL_CLASS,
  FORM_INPUT_CLASS,
  ModalShell,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
  showApiError,
} from "@era/satellite-kit/ui";
import PinPad from "@/components/access-card/PinPad";
import { useAccessCardWedge } from "@/components/access-card/useAccessCardWedge";
import { useStaffAuthMode } from "@/hooks/useStaffAuthMode";
import { isCardAndPinMode } from "@/lib/staff-auth-mode-shared";

export default function StaffCardSwitch(props: { pinSession: boolean }) {
  const t = useTranslations("pin");
  const [open, setOpen] = useState(false);
  const [staffLogin, setStaffLogin] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pendingCard, setPendingCard] = useState("");
  const staffAuthMode = useStaffAuthMode();
  const cardAndPin = isCardAndPinMode(staffAuthMode);

  function pinError(code: string | undefined, status: number) {
    if (code === "PIN_LOCKED" || status === 429) return t("locked");
    if (code === "STAFF_INACTIVE") return t("inactive");
    if (code === "CARD_UNKNOWN") return t("unknownCard");
    if (code === "PIN_REQUIRED") return t("pinRequiredAfterCard");
    if (code === "CARD_REQUIRED") return t("cardRequired");
    if (code === "TERMINAL_REQUIRED") return t("terminalRequired");
    if (code === "INVALID_LOGIN_OR_PIN" || status === 401) return t("invalidLoginOrPin");
    return t("invalidLoginOrPin");
  }

  async function loginByCard(payload: string) {
    if (cardAndPin && pin.length < 4) {
      setPendingCard(payload);
      setError(t("pinRequiredAfterCard"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          card: payload,
          ...(cardAndPin ? { pin } : {}),
        }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        const message = pinError(body?.error, res.status);
        setError(message);
        showApiError(body, message);
        return;
      }
      window.location.reload();
    } finally {
      setBusy(false);
    }
  }

  useAccessCardWedge({
    enabled: props.pinSession,
    mode: open ? "always" : "idle-screen",
    onCard: (payload) => {
      if (cardAndPin) {
        setPendingCard(payload);
        setPin("");
        return;
      }
      void loginByCard(payload);
    },
  });

  async function submitPin() {
    if (cardAndPin) {
      if (!pendingCard) {
        setError(t("cardRequired"));
        return;
      }
      await loginByCard(pendingCard);
      return;
    }
    const login = staffLogin.trim();
    if (!login) {
      setError(t("loginRequired"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login, pin }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        const message = pinError(body?.error, res.status);
        setError(message);
        showApiError(body, message);
        return;
      }
      window.location.reload();
    } finally {
      setBusy(false);
    }
  }

  if (!props.pinSession) return null;

  return (
    <>
      <button
        type="button"
        className={SECONDARY_BUTTON_CLASS}
        onClick={() => {
          setOpen(true);
          setPin("");
          setStaffLogin("");
          setPendingCard("");
          setError("");
        }}
      >
        {t("switchStaff")}
      </button>
      <ModalShell open={open} title={t("switchStaff")} onClose={() => setOpen(false)}>
        <p className="mb-3 text-sm text-[#2980B9]" data-testid="card-ready">
          {cardAndPin ? (pendingCard ? t("cardCaptured") : t("cardReadyAndPin")) : t("cardReady")}
        </p>
        {!cardAndPin ? <p className="mb-3 text-sm text-[#7F8C8D]">{t("loginHint")}</p> : null}
        {error ? <p className="mb-2 text-sm text-[#C0392B]">{error}</p> : null}
        {!cardAndPin ? (
          <label className={`${AUTH_FIELD_LABEL_CLASS} mb-2 block`}>
            {t("loginLabel", { defaultValue: "Login" })}
            <input
              className={`${FORM_INPUT_CLASS} mt-1 w-full`}
              value={staffLogin}
              onChange={(e) => setStaffLogin(e.target.value)}
              autoComplete="username"
              disabled={busy}
            />
          </label>
        ) : null}
        <p className="mb-2 tracking-[0.3em] text-[#34495E]">{pin ? "•".repeat(pin.length) : t("pin")}</p>
        <PinPad value={pin} onChange={setPin} disabled={busy} />
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => setOpen(false)}>
            {t("cancel")}
          </button>
          <button type="button" className={PRIMARY_BUTTON_CLASS} disabled={busy} onClick={() => void submitPin()}>
            {busy ? t("submitBusy") : t("submit")}
          </button>
        </div>
      </ModalShell>
    </>
  );
}