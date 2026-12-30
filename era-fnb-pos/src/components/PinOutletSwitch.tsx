"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { showApiError } from "@era/satellite-kit/ui";
import PinPad from "@/components/access-card/PinPad";

type MeOutlets = {
  pin?: boolean;
  outletSwitchEnabled?: boolean;
  outletName?: string | null;
  outletId?: string | null;
  assignedOutlets?: Array<{ id: string; name: string }>;
};

type Props = {
  className?: string;
  /** When false, outlet PIN modal does not open (e.g. unsent-kitchen prompt cancelled). */
  beforeOpen?: () => Promise<boolean>;
  id?: string;
};

export default function PinOutletSwitch({ className = "", beforeOpen, id }: Props) {
  const t = useTranslations("selectOutlet");
  const [me, setMe] = useState<MeOutlets | null>(null);
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    void fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setMe(data))
      .catch(() => setMe(null));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  if (!me?.pin) return null;

  const label = me.outletName?.trim() || t("pickOutlet");

  if (!me.outletSwitchEnabled) {
    return (
      <span
        id={id}
        className={`max-w-[8rem] truncate rounded-full bg-[#EAF3FB] px-2.5 py-1 text-xs font-semibold text-[#2980B9] ${className}`}
      >
        {label}
      </span>
    );
  }

  const currentOutletId = me?.outletId?.trim() ?? null;
  const switchTargetIsCurrent = Boolean(
    targetId && currentOutletId && targetId === currentOutletId,
  );

  async function confirmSwitch() {
    if (!targetId || pin.length < 4 || switchTargetIsCurrent) return;
    setBusy(true);
    try {
      const res = await fetch("/api/auth/pin/switch-outlet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outletId: targetId, pin }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showApiError(data, t("pinSwitchFailed"));
        return;
      }
      setOpen(false);
      setPin("");
      window.location.reload();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        id={id}
        className={`max-w-[8rem] truncate rounded-full bg-[#EAF3FB] px-2.5 py-1 text-xs font-semibold text-[#2980B9] hover:bg-[#D6E8F8] ${className}`}
        onClick={() => {
          void (async () => {
            if (beforeOpen && !(await beforeOpen())) return;
            setOpen(true);
            setPin("");
            const firstOther =
              me.assignedOutlets?.find((o) => o.id !== currentOutletId)?.id ?? null;
            setTargetId(firstOther);
          })();
        }}
      >
        {label}
      </button>
      {open ? (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-4 shadow-lg">
            <p className="text-sm font-semibold text-[#2C3E50]">{t("pinSwitchTitle")}</p>
            <ul className="my-3 max-h-40 space-y-1 overflow-y-auto">
              {(me.assignedOutlets ?? []).map((o) => {
                const isCurrent = o.id === currentOutletId;
                return (
                <li key={o.id}>
                  <label className={`flex items-center gap-2 text-sm ${isCurrent ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}>
                    <input
                      type="radio"
                      name="pin-switch-outlet"
                      checked={targetId === o.id}
                      disabled={isCurrent}
                      onChange={() => setTargetId(o.id)}
                    />
                    {o.name}
                    {isCurrent ? ` (${t("pinSwitchCurrent")})` : ""}
                  </label>
                </li>
              );
              })}
            </ul>
            <PinPad value={pin} onChange={setPin} disabled={busy} />
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="flex-1 rounded-lg border border-[#D5DADF] px-3 py-2 text-sm"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                {t("pinSwitchCancel")}
              </button>
              <button
                type="button"
                className="flex-1 rounded-lg bg-[#2980B9] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                disabled={busy || pin.length < 4 || !targetId || switchTargetIsCurrent}
                onClick={() => void confirmSwitch()}
              >
                {t("pinSwitchConfirm")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}