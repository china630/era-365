"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Bell, BellOff } from "lucide-react";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";
import { CARD_CLASS } from "@/lib/design-system";
import {
  FORM_INPUT_CLASS,
  MODAL_CHECKBOX_CLASS,
  PRIMARY_BUTTON_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import {
  isCashierOrManagerRole,
  isWaiterRoleCode,
  kitchenStatusLabelKey,
  shortTicketRef,
} from "@/lib/kitchen-ui.pure";
import { useOutletStream } from "@/lib/hooks/useOutletStream";
type WaiterLine = {
  id: string;
  description: string;
  qty: number;
  kitchenStatus: string;
  firedAt?: string | null;
  doneAt?: string | null;
  servedAt?: string | null;
  courseNumber: number;
  notes?: string | null;
  kitchenFireBatchId?: string | null;
  ticket: {
    id: string;
    waiterLabel?: string | null;
    table?: { code: string; id?: string } | null;
    outlet: { code: string; name: string };
  };
};

type WaiterNotification = {
  id: string;
  lineId: string;
  ticketId: string;
  payload?: { description?: string; qty?: number; table?: string | null } | null;
};

type PrintJobMini = {
  id: string;
  ticketId: string | null;
  status: string;
  type: string;
};

const MUTE_KEY = "era-fnb-garson-notify-mute";

function playReadyChime() {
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

export default function GarsonKitchenPanel() {
  const t = useTranslations("kds");
  const [lines, setLines] = useState<WaiterLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [tab, setTab] = useState<"ready" | "prep" | "active">("ready");
  const [courseFilter, setCourseFilter] = useState<string>("all");
  const [tableSearch, setTableSearch] = useState("");
  const [offline, setOffline] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [outletId, setOutletId] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);
  const [printOnly, setPrintOnly] = useState(false);
  const [showPrintCol, setShowPrintCol] = useState(false);
  const [printJobs, setPrintJobs] = useState<PrintJobMini[]>([]);
  const [notifications, setNotifications] = useState<WaiterNotification[]>([]);
  const [toastIds, setToastIds] = useState<string[]>([]);
  const [mute, setMute] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const shownNotifyRef = useRef<Set<string>>(new Set());
  const staffKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setMute(localStorage.getItem(MUTE_KEY) === "1");
  }, []);

  useEffect(() => {
    void fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        const r = typeof me?.role === "string" ? me.role : null;
        setRole(r);
        setOutletId(typeof me?.outletId === "string" ? me.outletId : null);
        if (isWaiterRoleCode(r)) setScope("mine");
        else if (isCashierOrManagerRole(r)) setScope("all");
        const login = typeof me?.login === "string" ? me.login : me?.id ?? "";
        if (staffKeyRef.current && staffKeyRef.current !== login) {
          setToastIds([]);
          shownNotifyRef.current.clear();
        }
        staffKeyRef.current = login;
      })
      .catch(() => undefined);
  }, []);

  const loadContext = useCallback(async () => {
    const res = await fetch("/api/kds/context");
    const data = await res.json().catch(() => null);
    if (!res.ok) return;
    setPrintOnly(Boolean(data?.printOnlyOutlet));
    const mode = String(data?.deliveryMode ?? "");
    setShowPrintCol(mode === "PRINT" || mode === "BOTH");
  }, []);

  const loadPrintJobs = useCallback(async () => {
    if (!showPrintCol && !printOnly) return;
    const res = await fetch("/api/print-jobs?unprinted=0");
    const data = await res.json().catch(() => null);
    if (!res.ok) return;
    const jobs = Array.isArray(data?.jobs) ? (data.jobs as PrintJobMini[]) : [];
    setPrintJobs(jobs.filter((j) => j.type === "KITCHEN_TICKET" || j.type === "BAR_TICKET"));
  }, [printOnly, showPrintCol]);

  const loadNotifications = useCallback(async () => {
    const res = await fetch("/api/waiter/notifications");
    const data = await res.json().catch(() => null);
    if (!res.ok) return;
    const rows = Array.isArray(data?.notifications)
      ? (data.notifications as WaiterNotification[])
      : [];
    setNotifications(rows);
    const fresh = rows.filter((n) => !shownNotifyRef.current.has(n.id));
    if (fresh.length > 0) {
      for (const n of fresh) shownNotifyRef.current.add(n.id);
      setToastIds((prev) => [...fresh.map((n) => n.id), ...prev].slice(0, 3));
      if (!mute && audioUnlocked) playReadyChime();
    }
  }, [audioUnlocked, mute]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/waiter/kitchen-lines?scope=${scope}&tab=${tab}`,
      );
      if (!res.ok) {
        setLoadError(true);
        setOffline(res.status === 0);
        setLoading(false);
        if (res.status !== 0) {
          const data = await res.json().catch(() => null);
          showApiError(data, t("garsonLoadFailed"));
        }
        return;
      }
      setLoadError(false);
      setOffline(false);
      const data = await res.json().catch(() => null);
      const list = Array.isArray(data?.lines) ? (data.lines as WaiterLine[]) : [];
      setLines(list);
      setLoading(false);
    } catch {
      setLoadError(true);
      setOffline(true);
      setLoading(false);
    }
  }, [scope, tab, t]);

  const refreshAll = useCallback(() => {
    void load();
    void loadNotifications();
    void loadPrintJobs();
  }, [load, loadNotifications, loadPrintJobs]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  useEffect(() => {
    setLoading(true);
    refreshAll();
    const timer = setInterval(refreshAll, 15000);
    return () => clearInterval(timer);
  }, [refreshAll]);

  useOutletStream(outletId ?? undefined, refreshAll);

  useEffect(() => {
    if (!toastIds.length) return;
    const timer = setTimeout(() => setToastIds((prev) => prev.slice(0, -1)), 5000);
    return () => clearTimeout(timer);
  }, [toastIds]);

  const printStatusByTicket = useMemo(() => {
    const map = new Map<string, string>();
    for (const job of printJobs) {
      if (!job.ticketId) continue;
      if (!map.has(job.ticketId)) map.set(job.ticketId, job.status);
    }
    return map;
  }, [printJobs]);

  const courseOptions = useMemo(() => {
    const set = new Set<number>();
    for (const line of lines) if (line.courseNumber > 0) set.add(line.courseNumber);
    return [...set].sort((a, b) => a - b);
  }, [lines]);

  const filteredLines = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return lines.filter((line) => {
      if (courseFilter === "none" && line.courseNumber > 1) return false;
      if (courseFilter !== "all" && courseFilter !== "none") {
        const n = Number(courseFilter);
        if (Number.isFinite(n) && line.courseNumber !== n) return false;
      }
      if (q) {
        const code = line.ticket.table?.code?.toLowerCase() ?? "";
        if (!code.includes(q)) return false;
      }
      return true;
    });
  }, [courseFilter, lines, tableSearch]);

  const readyTables = useMemo(() => {
    const set = new Set<string>();
    for (const line of lines) {
      if (line.kitchenStatus === "DONE" && line.ticket.table?.code) {
        set.add(line.ticket.table.code);
      }
    }
    return set;
  }, [lines]);

  function toggleMute() {
    const next = !mute;
    setMute(next);
    localStorage.setItem(MUTE_KEY, next ? "1" : "0");
  }

  function unlockAudio() {
    setAudioUnlocked(true);
  }

  async function serve(lineIds: string[]) {
    const res = await fetch("/api/waiter/kitchen-lines/serve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lineIds }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t("garsonAckFailed"));
      return;
    }
    showSuccess(t("garsonAckOk"));
    setSelected(new Set());
    await load();
  }

  async function markNotificationsRead() {
    await fetch("/api/waiter/notifications", { method: "PATCH" });
    setNotifications([]);
    shownNotifyRef.current.clear();
  }

  async function retryPrintForTicket(ticketId: string) {
    const job = printJobs.find((j) => j.ticketId === ticketId);
    if (!job) return;
    const res = await fetch(`/api/print-jobs/${job.id}/retry`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showApiError(data, t("garsonPrintRetryFailed"));
      return;
    }
    showSuccess(t("garsonPrintRetryOk"));
    await loadPrintJobs();
  }

  function toggleLine(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const selectedReady = [...selected].filter((id) => {
    const line = lines.find((l) => l.id === id);
    return line?.kitchenStatus === "DONE";
  });

  const statusLabel = (line: WaiterLine) =>
    t(kitchenStatusLabelKey(line.kitchenStatus, line.servedAt));

  const printLabel = (status: string | undefined) => {
    if (!status) return "—";
    if (status === "QUEUED") return t("printStatusQueued");
    if (status === "PRINTED") return t("printStatusPrinted");
    if (status === "FAILED") return t("printStatusFailed");
    return status;
  };

  return (
    <div className="relative space-y-4" onClick={unlockAudio} onKeyDown={unlockAudio} role="presentation">
      <GarsonNotifyHeader
        notifications={notifications}
        notifyOpen={notifyOpen}
        setNotifyOpen={setNotifyOpen}
        mute={mute}
        toggleMute={toggleMute}
        markRead={() => void markNotificationsRead()}
        t={t}
      />
      {toastIds.map((id) => {
        const n = notifications.find((row) => row.id === id);
        const payload = n?.payload;
        return (
          <p
            key={id}
            className="rounded border border-[#27AE60] bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
          >
            {t("garsonToastReady", {
              table: payload?.table ?? "—",
              qty: payload?.qty ?? 1,
              dish: payload?.description ?? "",
            })}
          </p>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/floor" className="text-sm font-medium text-[#2980B9] underline">
          {t("garsonBackFloor")}
        </Link>
        <h1 className="text-xl font-semibold text-[#2C3E50]">{t("garsonTitle")}</h1>
      </div>
      <p className="text-sm text-[#7F8C8D]">{t("garsonHint")}</p>
      {offline || loadError ? (
        <p className="rounded border border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t("garsonOffline")}
        </p>
      ) : null}
      {loadError && !offline ? (
        <button
          type="button"
          className="text-sm text-[#2980B9] underline"
          onClick={() => void refreshAll()}
        >
          {t("garsonRetry")}
        </button>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {(["mine", "all"] as const).map((s) => (
          <button
            key={s}
            type="button"
            className={`rounded border px-3 py-1 text-sm ${scope === s ? "border-[#2980B9] bg-[#2980B9] text-white" : "border-[#BDC3C7]"}`}
            onClick={() => setScope(s)}
          >
            {t(s === "mine" ? "garsonScopeMine" : "garsonScopeAll")}
          </button>
        ))}
        {(["ready", "prep", "active"] as const).map((tb) => (
          <button
            key={tb}
            type="button"
            className={`rounded border px-3 py-1 text-sm ${tab === tb ? "border-[#27AE60] bg-[#27AE60] text-white" : "border-[#BDC3C7]"}`}
            onClick={() => setTab(tb)}
          >
            {t(`garsonTab_${tb}`)}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm text-[#2C3E50]">
          <span className="mb-1 block text-xs text-[#7F8C8D]">{t("garsonCourseFilter")}</span>
          <select
            className={FORM_INPUT_CLASS}
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
          >
            <option value="all">{t("garsonCourseAll")}</option>
            <option value="none">{t("garsonCourseNone")}</option>
            {courseOptions.map((n) => (
              <option key={n} value={String(n)}>
                {t("garsonCourse")} {n}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-[#2C3E50]">
          <span className="mb-1 block text-xs text-[#7F8C8D]">{t("garsonTableSearch")}</span>
          <input
            type="search"
            className={FORM_INPUT_CLASS}
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
            placeholder={t("garsonTableSearchPlaceholder")}
          />
        </label>
      </div>
      {selectedReady.length > 0 ? (
        <button
          type="button"
          disabled={offline}
          className={`${PRIMARY_BUTTON_CLASS} max-w-md`}
          onClick={() => void serve(selectedReady)}
        >
          {t("garsonServeSelected", { count: selectedReady.length })}
        </button>
      ) : null}
      {loading ? (
        <p className="text-sm text-[#7F8C8D]">{t("garsonLoading")}</p>
      ) : filteredLines.length === 0 ? (
        <p className={`${CARD_CLASS} p-4 text-sm text-[#7F8C8D]`}>
          {tab === "ready" ? t("garsonEmpty") : t("garsonEmptyActive")}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className={`${CARD_CLASS} w-full min-w-[960px] text-left text-sm`}>
            <thead>
              <tr className="border-b border-[#EBEDF0] text-xs uppercase text-[#7F8C8D]">
                <th className="p-2 w-8" />
                <th className="p-2">{t("garsonColOutlet")}</th>
                <th className="p-2">{t("garsonColTable")}</th>
                <th className="p-2">{t("garsonColTicket")}</th>
                <th className="p-2">{t("garsonColFired")}</th>
                <th className="p-2">{t("garsonColCourse")}</th>
                <th className="p-2">{t("garsonColQty")}</th>
                <th className="p-2">{t("garsonColDish")}</th>
                <th className="p-2">{t("garsonColNote")}</th>
                <th className="p-2">{t("garsonColWaiter")}</th>
                <th className="p-2">{t("garsonColStatus")}</th>
                <th className="p-2">{t("garsonColReady")}</th>
                {showPrintCol || printOnly ? <th className="p-2">{t("garsonColPrint")}</th> : null}
                <th className="p-2">{t("garsonColAction")}</th>
              </tr>
            </thead>
            <tbody>
              {filteredLines.map((line) => {
                const tableCode = line.ticket.table?.code ?? "—";
                const readyBadge = readyTables.has(tableCode);
                return (
                  <tr key={line.id} className="border-b border-[#EBEDF0]">
                    <td className="p-2">
                      <input
                        type="checkbox"
                        className={MODAL_CHECKBOX_CLASS}
                        disabled={line.kitchenStatus !== "DONE" || offline}
                        checked={selected.has(line.id)}
                        onChange={() => toggleLine(line.id)}
                        aria-label={t("garsonSelectLine")}
                      />
                    </td>
                    <td className="p-2 text-xs">{line.ticket.outlet.code}</td>
                    <td className="p-2">
                      <Link href="/floor" className="font-medium text-[#2980B9] underline">
                        {tableCode}
                        {readyBadge ? (
                          <span
                            className="ml-1 inline-block h-2 w-2 rounded-full bg-[#27AE60]"
                            title={t("garsonTableReady")}
                          />
                        ) : null}
                      </Link>
                    </td>
                    <td className="p-2 tabular-nums">{shortTicketRef(line.ticket.id)}</td>
                    <td className="p-2 tabular-nums">
                      {line.firedAt ? bakuDateTimeDisplay(line.firedAt) : "—"}
                    </td>
                    <td className="p-2">
                      {line.courseNumber > 1 ? line.courseNumber : "—"}
                    </td>
                    <td className="p-2 tabular-nums">{line.qty}</td>
                    <td className="p-2">{line.description}</td>
                    <td className="p-2 text-xs text-[#7F8C8D]">{line.notes ?? ""}</td>
                    <td className="p-2 text-xs">{line.ticket.waiterLabel ?? "—"}</td>
                    <td className="p-2">{statusLabel(line)}</td>
                    <td className="p-2 tabular-nums">
                      {line.doneAt ? bakuDateTimeDisplay(line.doneAt) : "—"}
                    </td>
                    {showPrintCol || printOnly ? (
                      <td className="p-2 text-xs">
                        {printLabel(printStatusByTicket.get(line.ticket.id))}
                        {printStatusByTicket.get(line.ticket.id) === "FAILED" ? (
                          <button
                            type="button"
                            className="ml-2 text-[#2980B9] underline"
                            onClick={() => void retryPrintForTicket(line.ticket.id)}
                          >
                            {t("garsonPrintRetry")}
                          </button>
                        ) : null}
                      </td>
                    ) : null}
                    <td className="p-2">
                      {line.kitchenStatus === "DONE" ? (
                        <button
                          type="button"
                          disabled={offline}
                          className="text-[#2980B9] underline"
                          onClick={() => void serve([line.id])}
                        >
                          {t("garsonAck")}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function GarsonNotifyHeader(props: {
  notifications: WaiterNotification[];
  notifyOpen: boolean;
  setNotifyOpen: (v: boolean) => void;
  mute: boolean;
  toggleMute: () => void;
  markRead: () => void;
  t: ReturnType<typeof useTranslations<"kds">>;
}) {
  const count = props.notifications.length;
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <button
        type="button"
        className="relative flex min-h-10 items-center gap-2 rounded border border-[#BDC3C7] px-3 text-sm"
        onClick={() => props.setNotifyOpen(!props.notifyOpen)}
      >
        <Bell className="h-4 w-4" />
        {count > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C0392B] px-1 text-xs text-white">
            {count}
          </span>
        ) : null}
        {props.t("garsonNotifications")}
      </button>
      <button
        type="button"
        className="flex min-h-10 items-center gap-1 rounded border border-[#BDC3C7] px-2 text-sm"
        onClick={props.toggleMute}
        title={props.mute ? props.t("garsonUnmute") : props.t("garsonMute")}
      >
        {props.mute ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
      </button>
      {props.notifyOpen ? (
        <div className={`${CARD_CLASS} absolute right-4 top-20 z-50 max-w-sm p-3 shadow-lg`}>
          <div className="mb-2 flex items-center justify-between">
            <p className="m-0 text-sm font-semibold">{props.t("garsonNotificationsTitle")}</p>
            <button type="button" className="text-xs text-[#2980B9] underline" onClick={props.markRead}>
              {props.t("garsonMarkAllRead")}
            </button>
          </div>
          {count === 0 ? (
            <p className="m-0 text-xs text-[#7F8C8D]">{props.t("garsonNotificationsEmpty")}</p>
          ) : (
            <ul className="m-0 max-h-48 list-none space-y-2 overflow-y-auto p-0 text-xs">
              {props.notifications.map((n) => (
                <li key={n.id}>
                  {props.t("garsonToastReady", {
                    table: n.payload?.table ?? "—",
                    qty: n.payload?.qty ?? 1,
                    dish: n.payload?.description ?? "",
                  })}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}