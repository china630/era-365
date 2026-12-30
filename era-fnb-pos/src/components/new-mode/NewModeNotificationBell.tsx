"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  MODAL_CHECKBOX_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";
import { bakuTimeLabel } from "@era/satellite-kit/time";

type NotificationRow = {
  id: string;
  kind: string;
  ticketId?: string | null;
  createdAt: string;
  payload?: Record<string, unknown> | null;
};

const SOUND_KEY = "era.fnb.newMode.notifySoundOff";
const STAFF_KEY = "era.fnb.newMode.notifyStaffKey";

function playNotifyChime() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.start();
    setTimeout(() => {
      osc.stop();
      void ctx.close();
    }, 160);
  } catch {
    /* no audio */
  }
}

type Props = {
  outletId?: string;
  onNavigate?: (href: string) => void;
};

export default function NewModeNotificationBell({ outletId, onNavigate }: Props) {
  const t = useTranslations("newMode.notifications");
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [soundOff, setSoundOff] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [toastIds, setToastIds] = useState<string[]>([]);
  const shownRef = useRef<Set<string>>(new Set());
  const staffKeyRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      setSoundOff(localStorage.getItem(SOUND_KEY) === "1");
    } catch {
      setSoundOff(false);
    }
  }, []);

  useEffect(() => {
    const unlock = () => setAudioUnlocked(true);
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    void fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        const login = typeof me?.login === "string" ? me.login : me?.id ?? "";
        if (staffKeyRef.current && staffKeyRef.current !== login) {
          setToastIds([]);
          shownRef.current.clear();
        }
        staffKeyRef.current = login;
        try {
          localStorage.setItem(STAFF_KEY, login);
        } catch {
          /* ignore */
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const onStaffSwitch = () => {
      setToastIds([]);
      shownRef.current.clear();
    };
    window.addEventListener("era-fnb-staff-switch", onStaffSwitch);
    return () => window.removeEventListener("era-fnb-staff-switch", onStaffSwitch);
  }, []);

  const load = useCallback(async () => {
    const res = await fetch("/api/waiter/notifications");
    if (!res.ok) return;
    const data = (await res.json().catch(() => null)) as { notifications?: NotificationRow[] } | null;
    const list = data?.notifications ?? [];
    setRows(list);
    const fresh = list.filter((n) => !shownRef.current.has(n.id));
    if (fresh.length > 0) {
      for (const n of fresh) shownRef.current.add(n.id);
      setToastIds((prev) => [...fresh.map((n) => n.id), ...prev].slice(0, 3));
      if (!soundOff && audioUnlocked) playNotifyChime();
    }
  }, [audioUnlocked, soundOff]);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(id);
  }, [load, outletId]);

  useEffect(() => {
    if (!toastIds.length) return;
    const timer = setTimeout(() => setToastIds((prev) => prev.slice(0, -1)), 5000);
    return () => clearTimeout(timer);
  }, [toastIds]);

  const unread = rows.length;

  async function readAll() {
    await fetch("/api/waiter/notifications", { method: "PATCH" });
    setRows([]);
    setToastIds([]);
    shownRef.current.clear();
  }

  function labelFor(row: NotificationRow): string {
    if (row.kind === "LINE_READY") return t("readyToast", { count: 1 });
    if (row.kind === "MANAGER_REQUEST") return t("newManagerRequest");
    if (row.kind === "MANAGER_REQUEST_DECISION") {
      const status = row.payload?.status;
      return status === "REJECTED" ? t("requestRejected") : t("requestApproved");
    }
    return row.kind;
  }

  function navigateFor(row: NotificationRow) {
    if (row.kind === "MANAGER_REQUEST") {
      onNavigate?.("/manager-requests");
      return;
    }
    if (row.kind === "MANAGER_REQUEST_DECISION" && row.ticketId) {
      onNavigate?.(`/floor?ticket=${encodeURIComponent(row.ticketId)}`);
      return;
    }
    if (row.kind === "LINE_READY" && row.ticketId) {
      onNavigate?.(`/floor?ticket=${encodeURIComponent(row.ticketId)}`);
    }
  }

  return (
    <>
      <button
        type="button"
        className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-[#D5DADF]"
        aria-label={t("title")}
        onClick={() => {
          setOpen((v) => !v);
          void load();
        }}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C0392B] px-1 text-xs font-bold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </button>
      {toastIds.length > 0 ? (
        <div className="pointer-events-none fixed bottom-16 right-4 z-50 flex max-w-sm flex-col gap-2">
          {toastIds.map((id) => {
            const row = rows.find((r) => r.id === id);
            if (!row) return null;
            return (
              <button
                key={id}
                type="button"
                className="pointer-events-auto rounded-lg border border-[#D5DADF] bg-white px-3 py-2 text-left text-sm shadow-lg"
                onClick={() => {
                  navigateFor(row);
                  setToastIds((prev) => prev.filter((x) => x !== id));
                }}
              >
                {labelFor(row)}
              </button>
            );
          })}
        </div>
      ) : null}
      {open ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setOpen(false)}>
          <aside
            className="flex h-full w-full max-w-md flex-col bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="text-lg font-semibold">{t("title")}</h2>
              <button type="button" className={SECONDARY_BUTTON_CLASS} onClick={() => void readAll()}>
                {t("readAll")}
              </button>
            </header>
            <label className="flex items-center gap-2 border-b px-4 py-2 text-sm">
              <input
                type="checkbox"
                className={MODAL_CHECKBOX_CLASS}
                checked={soundOff}
                onChange={(e) => {
                  const next = e.target.checked;
                  setSoundOff(next);
                  try {
                    localStorage.setItem(SOUND_KEY, next ? "1" : "0");
                  } catch {
                    /* ignore */
                  }
                }}
              />
              {t("soundOff")}
            </label>
            <ul className="flex-1 list-none space-y-1 overflow-y-auto p-3">
              {rows.length === 0 ? (
                <li className="text-sm text-[#7F8C8D]">{t("empty")}</li>
              ) : (
                rows.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      className="w-full rounded border border-[#EBEDF0] px-3 py-2 text-left text-sm hover:bg-[#F4F6F7]"
                      onClick={() => {
                        navigateFor(row);
                        setOpen(false);
                      }}
                    >
                      <p className="text-xs text-[#7F8C8D]">{bakuTimeLabel(row.createdAt)}</p>
                      <p>{labelFor(row)}</p>
                    </button>
                  </li>
                ))
              )}
            </ul>
            <div className="border-t p-3">
              <button type="button" className={PRIMARY_BUTTON_CLASS} onClick={() => setOpen(false)}>
                OK
              </button>
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}