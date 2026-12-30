"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  MODAL_CHECKBOX_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@era/satellite-kit/ui";

type NotificationRow = {
  id: string;
  kind: string;
  createdAt: string;
  payload?: Record<string, unknown> | null;
};

const SOUND_KEY = "era.fnb.newMode.notifySoundOff";

type Props = {
  outletId?: string;
};

export default function NewModeNotificationBell({ outletId }: Props) {
  const t = useTranslations("newMode.notifications");
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [soundOff, setSoundOff] = useState(false);

  useEffect(() => {
    try {
      setSoundOff(localStorage.getItem(SOUND_KEY) === "1");
    } catch {
      setSoundOff(false);
    }
  }, []);

  const load = useCallback(async () => {
    const res = await fetch("/api/waiter/notifications");
    if (!res.ok) return;
    const data = (await res.json().catch(() => null)) as { notifications?: NotificationRow[] } | null;
    setRows(data?.notifications ?? []);
  }, []);

  useEffect(() => {
    void load();
    const id = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(id);
  }, [load, outletId]);

  const unread = rows.length;

  async function readAll() {
    await fetch("/api/waiter/notifications", { method: "PATCH" });
    setRows([]);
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
                  <li
                    key={row.id}
                    className="rounded border border-[#EBEDF0] px-3 py-2 text-sm"
                  >
                    <p className="text-xs text-[#7F8C8D]">
                      {new Date(row.createdAt).toLocaleTimeString(undefined, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    <p>{labelFor(row)}</p>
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