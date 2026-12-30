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

export default function StaffCardSwitch(props: { pinSession: boolean }) {
  const t = useTranslations("pin");
  const [open, setOpen] = useState(false);
  const [staffLogin, setStaffLogin] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function pinError(code: string | undefined, status: number) {
    if (code === "PIN_LOCKED" || status === 429) return t("locked");
    if (code === "STAFF_INACTIVE") return t("inactive");
    if (code === "CARD_UNKNOWN") return t("unknownCard");
    if (code === "TERMINAL_REQUIRED") return t("terminalRequired");
    if (code === "INVALID_LOGIN_OR_PIN" || status === 401) return t("invalidLoginOrPin");
    return t("invalidLoginOrPin");
  }

  async function loginByCard(payload: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ card: payload }),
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
      void loginByCard(payload);
    },
  });

  async function submitPin() {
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
          setError("");
        }}
      >
        {t("switchStaff")}
      </button>
      <ModalShell open={open} title={t("switchStaff")} onClose={() => setOpen(false)}>
        <p className="mb-3 text-sm text-[#2980B9]" data-testid="card-ready">
          {t("cardReady")}
        </p>
        <p className="mb-3 text-sm text-[#7F8C8D]">{t("loginHint")}</p>
        {error ? <p className="mb-2 text-sm text-[#C0392B]">{error}</p> : null}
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