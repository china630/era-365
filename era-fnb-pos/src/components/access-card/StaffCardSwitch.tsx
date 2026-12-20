"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ModalShell, PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS, showApiError } from "@era/satellite-kit/ui";
import PinPad from "@/components/access-card/PinPad";
import { useAccessCardWedge } from "@/components/access-card/useAccessCardWedge";

export default function StaffCardSwitch(props: {
  pinSession: boolean;
  staff: { id: string; fullName: string }[];
}) {
  const t = useTranslations("pin");
  const [open, setOpen] = useState(false);
  const [staffId, setStaffId] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function cardError(code: string | undefined, status: number) {
    if (code === "PIN_LOCKED" || status === 429) return t("locked");
    if (code === "STAFF_INACTIVE") return t("inactive");
    if (code === "CARD_UNKNOWN") return t("unknownCard");
    if (code === "TERMINAL_REQUIRED") return t("terminalRequired");
    return t("invalid");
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
        const message = cardError(body?.error, res.status);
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
    if (!staffId) {
      setError(t("pickName"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffId, pin }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        const message = cardError(body?.error, res.status);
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
          setError("");
        }}
      >
        {t("switchStaff")}
      </button>
      <ModalShell open={open} title={t("switchStaff")} onClose={() => setOpen(false)}>
        <p className="mb-3 text-sm text-[#2980B9]" data-testid="card-ready">
          {t("cardReady")}
        </p>
        {error ? <p className="mb-2 text-sm text-[#C0392B]">{error}</p> : null}
        <div className="mb-3 flex flex-wrap gap-2">
          {props.staff.map((person) => (
            <button
              key={person.id}
              type="button"
              className={`rounded px-3 py-2 text-sm font-medium ${
                staffId === person.id ? "bg-[#2980B9] text-white" : "bg-[#EBEDF0] text-[#34495E]"
              }`}
              onClick={() => setStaffId(person.id)}
            >
              {person.fullName}
            </button>
          ))}
        </div>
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
