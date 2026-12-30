"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { bakuDateTimeDisplay } from "@era/satellite-kit/time";
import {
  ColorLegend,
  FORM_INPUT_CLASS,
  MODAL_CHECKBOX_CLASS,
  showApiError,
  showSuccess,
} from "@era/satellite-kit/ui";
import { CARD_CLASS } from "@/lib/design-system";
import { kitchenStatusLabelKey, isScheduledLineHidden } from "@/lib/kitchen-ui.pure";
import { useOutletStream } from "@/lib/hooks/useOutletStream";
type KdsLine = {
  id: string;
  description: string;
  qty: number;
  kitchenStatus: string;
  notes?: string | null;
  lineOp?: string | null;
  lineOpAt?: string | null;
  firedAt?: string | null;
  scheduledFireAt?: string | null;
  seatNo?: number | null;
  courseNumber?: number;
  menuItem?: { station: string } | null;
  modifiers?: Array<{ name: string; qty: number }>;
  ticket: {
    id: string;
    table?: { code: string } | null;
    outlet: { code: string; name: string };
    openedAt?: string | null;
    waiterLabel?: string | null;
  };
};

type KdsTab = "new" | "prep" | "ready" | "active";

function lineAnchorMs(line: KdsLine): number | null {
  const raw = line.firedAt ?? line.lineOpAt ?? line.ticket.openedAt ?? null;
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : null;
}

function elapsedMinutes(line: KdsLine, nowMs: number): number | null {
  const anchor = lineAnchorMs(line);
  if (anchor == null) return null;
  return Math.max(0, Math.floor((nowMs - anchor) / 60_000));
}

function timerBandClass(minutes: number | null): { border: string; badge: string } {
  if (minutes == null) return { border: "border-l-4 border-[#2980B9]", badge: "bg-[#EBEDF0] text-[#2C3E50]" };
  if (minutes < 10) return { border: "border-l-4 border-[#27AE60]", badge: "bg-emerald-50 text-emerald-900" };
  if (minutes <= 20) return { border: "border-l-4 border-amber-500", badge: "bg-amber-50 text-amber-900" };
  return { border: "border-l-4 border-[#C0392B]", badge: "bg-red-50 text-red-900" };
}

function batchKey(line: KdsLine): string {
  return `${line.ticket.id}:${line.firedAt ?? line.ticket.openedAt ?? "batch"}`;
}

export default function KdsPanel() {
  const t = useTranslations("kds");
  const [lines, setLines] = useState<KdsLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [offline, setOffline] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [tab, setTab] = useState<KdsTab>("new");
  const [station, setStation] = useState<string>("all");
  const [courseFilter, setCourseFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"fire" | "ticket">("fire");
  const [view, setView] = useState<"cards" | "list">("cards");
  const [showIkram, setShowIkram] = useState(true);
  const [showZayi, setShowZayi] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [printOnlyOutlet, setPrintOnlyOutlet] = useState(false);
  const [outletId, setOutletId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/kds/lines");
      if (!res.ok) {
        setForbidden(res.status === 403);
        setLoadError(res.status !== 403);
        setOffline(res.status === 0);
        setLoading(false);
        return;
      }
      setForbidden(false);
      setLoadError(false);
      setOffline(false);
      const data = await res.json();
      setLines(Array.isArray(data) ? data : []);
      setLoading(false);
    } catch {
      setForbidden(false);
      setLoadError(true);
      setOffline(true);
      setLoading(false);
    }
  }, []);

  const loadContext = useCallback(async () => {
    const [ctxRes, meRes] = await Promise.all([
      fetch("/api/kds/context"),
      fetch("/api/auth/me"),
    ]);
    const ctx = await ctxRes.json().catch(() => null);
    const me = await meRes.json().catch(() => null);
    if (ctxRes.ok) setPrintOnlyOutlet(Boolean(ctx?.printOnlyOutlet));
    if (meRes.ok) {
      setOutletId(typeof me?.outletId === "string" ? me.outletId : null);
    }
  }, []);

  useEffect(() => {
    void loadContext();
    void load();
    const loadTimer = setInterval(() => void load(), 5000);
    const tickTimer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => {
      clearInterval(loadTimer);
      clearInterval(tickTimer);
    };
  }, [load, loadContext]);

  useOutletStream(outletId ?? undefined, () => void load());

  const stations = useMemo(() => {
    const set = new Set<string>();
    for (const line of lines) {
      const st = line.menuItem?.station?.trim();
      if (st) set.add(st);
    }
    return [...set].sort();
  }, [lines]);

  const visibleLines = useMemo(() => {
    return lines.filter((line) => {
      if (isScheduledLineHidden(line.scheduledFireAt, nowMs)) return false;
      if (line.lineOp === "IKRAM" && !showIkram) return false;
      if (line.lineOp === "ZAY" && !showZayi) return false;
      const st = line.menuItem?.station ?? "MAIN";
      if (station !== "all" && st !== station) return false;
      if (courseFilter !== "all") {
        const course = Number(courseFilter);
        if (Number.isFinite(course) && (line.courseNumber ?? 1) !== course) return false;
      }
      const status = line.kitchenStatus;
      if (tab === "new" && status !== "FIRED" && status !== "VOID") return false;
      if (tab === "prep" && status !== "IN_PREP") return false;
      if (tab === "ready" && status !== "DONE") return false;
      if (tab === "active" && !["FIRED", "IN_PREP", "DONE", "VOID"].includes(status)) return false;
      return true;
    });
  }, [courseFilter, lines, nowMs, showIkram, showZayi, station, tab]);

  const sortedLines = useMemo(() => {
    const copy = [...visibleLines];
    copy.sort((a, b) => {
      if (sortBy === "ticket") {
        return a.ticket.id.localeCompare(b.ticket.id);
      }
      const am = lineAnchorMs(a) ?? 0;
      const bm = lineAnchorMs(b) ?? 0;
      return am - bm;
    });
    return copy;
  }, [sortBy, visibleLines]);

  const batches = useMemo(() => {
    const map = new Map<string, KdsLine[]>();
    for (const line of sortedLines) {
      const key = batchKey(line);
      const bucket = map.get(key) ?? [];
      bucket.push(line);
      map.set(key, bucket);
    }
    return [...map.entries()];
  }, [sortedLines]);

  async function patchLine(lineId: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/kds/lines/${lineId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) {
      showApiError(data, t("kdsUpdateFailed"));
      return false;
    }
    return true;
  }

  async function markDone(lineId: string) {
    if (await patchLine(lineId, { kitchenStatus: "DONE" })) {
      showSuccess(t("markReady"));
      await load();
    }
  }

  async function markInPrep(lineId: string) {
    if (await patchLine(lineId, { kitchenStatus: "IN_PREP" })) {
      showSuccess(t("kdsMarkInPrep"));
      await load();
    }
  }

  async function voidAck(lineId: string) {
    if (await patchLine(lineId, { voidAck: true })) {
      showSuccess(t("kdsVoidAckOk"));
      await load();
    }
  }

  async function bulkDone(ids: string[]) {
    for (const id of ids) {
      const line = lines.find((l) => l.id === id);
      if (line?.kitchenStatus === "FIRED" || line?.kitchenStatus === "IN_PREP") {
        await patchLine(id, { kitchenStatus: "DONE" });
      }
    }
    await load();
    setSelected(new Set());
  }

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const statusLabel = (line: KdsLine) => t(kitchenStatusLabelKey(line.kitchenStatus, null));

  const renderLineActions = (line: KdsLine) => {
    if (line.kitchenStatus === "VOID") {
      return (
        <button
          type="button"
          className="text-xs text-[#2980B9] underline"
          onClick={() => void voidAck(line.id)}
        >
          {t("kdsVoidAck")}
        </button>
      );
    }
    if (printOnlyOutlet) return null;
    if (line.kitchenStatus === "FIRED") {
      return (
        <KdsRowActions
          onStart={() => void markInPrep(line.id)}
          onDone={() => void markDone(line.id)}
          startLabel={t("kdsStart")}
          doneLabel={t("markReady")}
        />
      );
    }
    if (line.kitchenStatus === "IN_PREP") {
      return (
        <button
          type="button"
          className="min-h-10 rounded bg-[#27AE60] px-2 py-1 text-xs text-white"
          onClick={() => void markDone(line.id)}
        >
          {t("markReady")}
        </button>
      );
    }
    return null;
  };

  return (
    <>
      {printOnlyOutlet ? (
        <p className={`${CARD_CLASS} mb-3 border-l-4 border-amber-500 p-3 text-sm text-amber-900`}>
          {t("kdsPrintOnlyOutlet")}
        </p>
      ) : null}
      {forbidden ? (
        <p className={`${CARD_CLASS} mb-3 border-l-4 border-[#C0392B] p-3 text-sm text-[#2C3E50]`}>
          {t("kdsForbidden")}
        </p>
      ) : null}
      {!forbidden && (offline || loadError) ? (
        <p className="mb-3 rounded border border-amber-500 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {t("kdsOffline")}
        </p>
      ) : null}
      {!forbidden && loadError ? (
        <button type="button" className="mb-3 text-sm text-[#2980B9] underline" onClick={() => void load()}>
          {t("kdsRetry")}
        </button>
      ) : null}
      <KdsToolbar
        tab={tab}
        setTab={setTab}
        station={station}
        setStation={setStation}
        stations={stations}
        courseFilter={courseFilter}
        setCourseFilter={setCourseFilter}
        sortBy={sortBy}
        setSortBy={setSortBy}
        view={view}
        setView={setView}
        showIkram={showIkram}
        setShowIkram={setShowIkram}
        showZayi={showZayi}
        setShowZayi={setShowZayi}
        t={t}
      />
      {selected.size > 0 ? (
        <button
          type="button"
          className="mb-3 min-h-12 rounded bg-[#27AE60] px-4 text-sm text-white"
          onClick={() => void bulkDone([...selected])}
        >
          {t("kdsDoneSelected", { count: selected.size })}
        </button>
      ) : null}
      {loading ? (
        <p className="text-sm text-[#7F8C8D]">{t("kdsLoading")}</p>
      ) : sortedLines.length === 0 ? (
        <p className={`${CARD_CLASS} p-4 text-sm text-[#7F8C8D]`}>{t("kdsEmpty")}</p>
      ) : (
        <>
          <ColorLegend
            className="mb-3"
            items={[
              { id: "fresh", label: t("timerFresh"), swatchClassName: "bg-[#27AE60]" },
              { id: "warn", label: t("timerWarn"), swatchClassName: "bg-amber-500" },
              { id: "late", label: t("timerLate"), swatchClassName: "bg-[#C0392B]" },
              { id: "done", label: t("kitchenStatusDone"), swatchClassName: "bg-[#EBEDF0]" },
            ]}
          />
          {view === "cards" ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {batches.map(([key, batchLines]) => {
                const head = batchLines[0];
                const minutes = elapsedMinutes(head, nowMs);
                const band = timerBandClass(minutes);
                return (
                  <div key={key} className={`${CARD_CLASS} p-3 ${band.border}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs uppercase text-[#7F8C8D]">
                          {head.ticket.outlet.code} · {head.ticket.table?.code ?? "—"}
                        </p>
                        <p className="text-xs text-[#7F8C8D]">
                          {head.ticket.waiterLabel ?? "—"} · #{head.ticket.id.slice(-6)}
                        </p>
                        <p className="text-xs tabular-nums text-[#7F8C8D]">
                          {head.firedAt ? bakuDateTimeDisplay(head.firedAt) : "—"}
                        </p>
                      </div>
                      {minutes != null ? (
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${band.badge}`}
                        >
                          {t("timerMinutes", { count: minutes })}
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="mt-2 text-xs text-[#2980B9] underline"
                      onClick={() => void bulkDone(batchLines.map((l) => l.id))}
                    >
                      {t("kdsAllReady")}
                    </button>
                    <ul className="mt-2 space-y-2 p-0">
                      {batchLines.map((line) => (
                        <li key={line.id} className="list-none border-t border-[#EBEDF0] pt-2">
                          <LineRow
                            line={line}
                            selected={selected.has(line.id)}
                            onToggle={() => toggleSelected(line.id)}
                            statusLabel={statusLabel(line)}
                            t={t}
                            actions={renderLineActions(line)}
                            isVoid={line.kitchenStatus === "VOID"}
                          />
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className={`${CARD_CLASS} w-full min-w-[900px] text-left text-sm`}>
                <thead>
                  <tr className="border-b border-[#EBEDF0] text-xs uppercase text-[#7F8C8D]">
                    <th className="p-2" />
                    <th className="p-2">{t("kdsColQty")}</th>
                    <th className="p-2">{t("kdsColDish")}</th>
                    <th className="p-2">{t("kdsColMod")}</th>
                    <th className="p-2">{t("kdsColNote")}</th>
                    <th className="p-2">{t("kdsColGuest")}</th>
                    <th className="p-2">{t("kdsColIkram")}</th>
                    <th className="p-2">{t("kdsColStatus")}</th>
                    <th className="p-2">{t("kdsColAction")}</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedLines.map((line) => (
                    <tr
                      key={line.id}
                      className={`border-b border-[#EBEDF0] ${line.kitchenStatus === "VOID" ? "bg-red-50" : ""}`}
                    >
                      <td className="p-2">
                        <input
                          type="checkbox"
                          className={MODAL_CHECKBOX_CLASS}
                          checked={selected.has(line.id)}
                          onChange={() => toggleSelected(line.id)}
                          disabled={line.kitchenStatus === "VOID"}
                        />
                      </td>
                      <td className="p-2 tabular-nums">{line.qty}</td>
                      <td className="p-2">{line.description}</td>
                      <td className="p-2 text-xs">
                        {(line.modifiers ?? []).map((m) => m.name).join(", ")}
                      </td>
                      <td className="p-2 text-xs">{line.notes ?? ""}</td>
                      <td className="p-2 text-xs">{line.seatNo ?? "—"}</td>
                      <td className="p-2 text-xs">
                        {line.lineOp === "IKRAM" ? t("kdsIkramTag") : line.lineOp === "ZAY" ? t("kdsZayiTag") : ""}
                      </td>
                      <td className="p-2">
                        {line.kitchenStatus === "VOID" ? (
                          <span className="font-semibold text-[#C0392B]">{t("kdsCancelTag")}</span>
                        ) : (
                          statusLabel(line)
                        )}
                      </td>
                      <td className="p-2">{renderLineActions(line)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}

function LineRow(props: {
  line: KdsLine;
  selected: boolean;
  onToggle: () => void;
  statusLabel: string;
  t: ReturnType<typeof useTranslations<"kds">>;
  actions: ReactNode;
  isVoid: boolean;
}) {
  return (
    <div className={props.isVoid ? "rounded border border-red-300 bg-red-50 p-1" : ""}>
      <div className="flex items-start gap-2">
        <input
          type="checkbox"
          className={MODAL_CHECKBOX_CLASS}
          disabled={props.isVoid}
          checked={props.selected}
          onChange={props.onToggle}
        />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[#2C3E50]">
            {props.line.qty}× {props.line.description}
          </p>
          {props.line.modifiers && props.line.modifiers.length > 0 ? (
            <p className="text-xs text-[#7F8C8D]">
              {props.line.modifiers.map((m) => m.name).join(", ")}
            </p>
          ) : null}
          {props.line.notes ? <p className="text-xs text-[#7F8C8D]">{props.line.notes}</p> : null}
          <p className="text-xs text-[#2980B9]">
            {props.isVoid ? props.t("kdsCancelTag") : props.statusLabel}
            {props.line.lineOp === "IKRAM" ? ` · ${props.t("kdsIkramTag")}` : ""}
            {props.line.lineOp === "ZAY" ? ` · ${props.t("kdsZayiTag")}` : ""}
          </p>
        </div>
        <div className="shrink-0">{props.actions}</div>
      </div>
    </div>
  );
}

function KdsToolbar(props: {
  tab: KdsTab;
  setTab: (t: KdsTab) => void;
  station: string;
  setStation: (s: string) => void;
  stations: string[];
  courseFilter: string;
  setCourseFilter: (s: string) => void;
  sortBy: "fire" | "ticket";
  setSortBy: (s: "fire" | "ticket") => void;
  view: "cards" | "list";
  setView: (v: "cards" | "list") => void;
  showIkram: boolean;
  setShowIkram: (v: boolean) => void;
  showZayi: boolean;
  setShowZayi: (v: boolean) => void;
  t: ReturnType<typeof useTranslations<"kds">>;
}) {
  return (
    <div className="mb-3 flex flex-wrap gap-2">
      {(["new", "prep", "ready", "active"] as const).map((tb) => (
        <button
          key={tb}
          type="button"
          className={`rounded border px-3 py-1 text-sm ${props.tab === tb ? "border-[#2980B9] bg-[#2980B9] text-white" : "border-[#BDC3C7]"}`}
          onClick={() => props.setTab(tb)}
        >
          {props.t(`kdsTab_${tb}`)}
        </button>
      ))}
      <select
        className={FORM_INPUT_CLASS}
        value={props.station}
        onChange={(e) => props.setStation(e.target.value)}
      >
        <option value="all">{props.t("kdsStationAll")}</option>
        {props.stations.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <select
        className={FORM_INPUT_CLASS}
        value={props.courseFilter}
        onChange={(e) => props.setCourseFilter(e.target.value)}
        title={props.t("garsonCourseFilter")}
      >
        <option value="all">{props.t("garsonCourseAll")}</option>
        {[1, 2, 3, 4, 5].map((n) => (
          <option key={n} value={String(n)}>
            {props.t("garsonCourse")} {n}
          </option>
        ))}
      </select>
      <select
        className={FORM_INPUT_CLASS}
        value={props.sortBy}
        onChange={(e) => props.setSortBy(e.target.value as "fire" | "ticket")}
      >
        <option value="fire">{props.t("kdsSortFire")}</option>
        <option value="ticket">{props.t("kdsSortTicket")}</option>
      </select>
      <button
        type="button"
        className={`rounded border px-3 py-1 text-sm ${props.view === "cards" ? "border-[#27AE60] bg-[#27AE60] text-white" : "border-[#BDC3C7]"}`}
        onClick={() => props.setView("cards")}
      >
        {props.t("kdsViewCards")}
      </button>
      <button
        type="button"
        className={`rounded border px-3 py-1 text-sm ${props.view === "list" ? "border-[#27AE60] bg-[#27AE60] text-white" : "border-[#BDC3C7]"}`}
        onClick={() => props.setView("list")}
      >
        {props.t("kdsViewList")}
      </button>
      <label className="flex items-center gap-1 text-sm">
        <input
          type="checkbox"
          className={MODAL_CHECKBOX_CLASS}
          checked={props.showIkram}
          onChange={(e) => props.setShowIkram(e.target.checked)}
        />
        {props.t("kdsShowIkram")}
      </label>
      <label className="flex items-center gap-1 text-sm">
        <input
          type="checkbox"
          className={MODAL_CHECKBOX_CLASS}
          checked={props.showZayi}
          onChange={(e) => props.setShowZayi(e.target.checked)}
        />
        {props.t("kdsShowZayi")}
      </label>
    </div>
  );
}

function KdsRowActions(props: {
  onStart: () => void;
  onDone: () => void;
  startLabel: string;
  doneLabel: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        className="min-h-9 rounded bg-[#2980B9] px-2 py-1 text-xs text-white"
        onClick={props.onStart}
      >
        {props.startLabel}
      </button>
      <button
        type="button"
        className="min-h-9 rounded bg-[#27AE60] px-2 py-1 text-xs text-white"
        onClick={props.onDone}
      >
        {props.doneLabel}
      </button>
    </div>
  );
}