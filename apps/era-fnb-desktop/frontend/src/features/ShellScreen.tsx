import { useEffect, useRef, useState } from "react";
import { MenuBar } from "@era/desktop-shell/shell/MenuBar";
import { ShellTabs } from "@era/desktop-shell/shell/ShellTabs";
import { StatusBar, VersionBanner } from "@era/desktop-shell/shell/StatusBar";
import { Toolbar } from "@era/desktop-shell/shell/Toolbar";
import { DialogFrame } from "@era/desktop-shell/dialogs/DialogFrame";
import { EnumSelect, NumberSpinner, TimezoneSelect, Toggle, UrlField } from "@era/desktop-shell/dialogs/settingsControls";
import { DatePanel } from "@era/desktop-shell/dialogs/DatePanel";
import type { DesktopApi, Snapshot } from "../bindings/types";
import { translate } from "../i18n";
import { menusFor } from "./menus";
import { HallBoard } from "./HallBoard";
import { TicketPanel } from "./TicketPanel";
import { ChecksTable } from "./ChecksTable";
import { PaymentPanel } from "./PaymentPanel";
import { ClosedCheckPanel } from "./ClosedCheckPanel";
import { PaymentsBoard } from "./PaymentsBoard";
import { KdsBoard } from "./KdsBoard";
import { ShiftBoard } from "./ShiftBoard";
import { PrintersDialog } from "./PrintersDialog";
import { PrintQueueDialog } from "./PrintQueueDialog";
import type { FloorView, KdsLine, TableView, Ticket } from "../bindings/types";

const empty: Snapshot = {
  version: "0.1.4",
  language: "az",
  phase: "connect",
  orgCode: "",
  baseURL: "",
  errorCode: "",
  retryAfter: "",
  deviceStatus: "",
  statusReason: "",
  profile: "CASHIER",
  kiosk: false,
  technicalMode: false,
  offline: false,
  outbox: 0,
  policyAt: "",
  fiscal: "NOT_CONFIGURED",
  printersReady: 0,
  printersTotal: 0,
  apiVersion: "",
  minClientVersion: "",
  versionMismatch: false,
  serverOlder: false,
  switches: {},
  outletName: "",
  deviceId: "",
};

export function ShellScreen({ api }: { api: DesktopApi }) {
  const [snap, setSnap] = useState<Snapshot>(empty);
  const [dialog, setDialog] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [tab, setTab] = useState("hall");
  const [zone, setZone] = useState("Asia/Baku");
  const [scale, setScale] = useState(100);
  const [sound, setSound] = useState(true);
  const [manual, setManual] = useState("");
  const [notice, setNotice] = useState("");
  const [day, setDay] = useState("2026-12-11");
  const [floor, setFloor] = useState<FloorView | null>(null);
  const [ticketId, setTicketId] = useState("");
  const [search, setSearch] = useState("");
  const [hallFilter, setHallFilter] = useState("");
  const [waiterFilter, setWaiterFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [preview, setPreview] = useState("");
  const [pin, setPin] = useState("");
  const [staffId, setStaffId] = useState("");
  const [staff, setStaff] = useState<{ id: string; fullName: string }[]>([]);
  const [paying, setPaying] = useState(false);
  const [previewKind, setPreviewKind] = useState<"precheck" | "receipt">("precheck");
  const searchRef = { current: null as HTMLInputElement | null };
  const [kds, setKds] = useState<KdsLine[]>([]);
  const seenKds = useRef(new Set<string>());

  async function reload() {
    const next = await api.getSnapshot();
    setSnap(next);
    if (next.phase === "ready") {
      const nextFloor = await api.getFloor();
      setFloor(nextFloor);
      if (nextFloor.conflicts.length > 0) setDialog("table.conflict");
      if (next.profile === "KDS") setKds(await api.listKds());
    }
  }
  useEffect(() => {
    void reload();
  }, []);
  useEffect(() => {
    if (snap.phase !== "ready" || (snap.profile !== "KDS" && tab !== "kds")) return;
    const timer = window.setInterval(() => {
      void api.listKds().then(setKds);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [api, snap.phase, snap.profile, tab]);
  useEffect(() => {
    const fresh = kds.filter((line) => !seenKds.current.has(line.lineId));
    if (seenKds.current.size > 0 && fresh.length > 0 && sound) {
      try {
        const ctx = new AudioContext();
        const osc = ctx.createOscillator();
        osc.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
      } catch {
        /* AudioContext is unavailable in some mocked browsers. */
      }
    }
    for (const line of kds) seenKds.current.add(line.lineId);
  }, [kds, sound]);
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "F2") {
        event.preventDefault();
        void api.quickCheck().then(async (id) => {
          setTicketId(id);
          await reload();
        });
      }
      if (event.key === "F4" && ticketId) {
        event.preventDefault();
        void startPrecheck(ticketId, false);
      }
      if (event.ctrlKey && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setTab("checks");
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ticketId]);

  async function startPrecheck(id: string, reprint: boolean) {
    try {
      await api.printPrecheck(id, "", reprint);
      await reload();
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (message === "printer_unbound") setDialog("printer.unbound");
      else if (message === "UNKNOWN") {
        setNotice(translate(snap.language, "print.unknown"));
        await reload();
      }
    }
  }

  async function openTable(table: TableView) {
    if (table.ticketId) {
      setTicketId(table.ticketId);
      return;
    }
    const id = await api.openTable(table.id, Math.max(1, table.seats > 0 ? 2 : 1));
    setTicketId(id);
    await reload();
  }

  const tr = (key: string) => translate(snap.language, key);
  const labels = { ok: tr("shell.ok"), cancel: tr("shell.cancel"), apply: tr("shell.apply") };
  const errorText =
    snap.errorCode === "org_suspended"
      ? tr("connect.suspended")
      : snap.errorCode === "rate_limited"
        ? `${tr("connect.rate")} ${snap.retryAfter}`.trim()
        : snap.errorCode === "network"
          ? tr("connect.network")
          : snap.errorCode === "org_not_found"
            ? tr("connect.notFound")
            : snap.statusReason === "device_revoked"
              ? tr("connect.suspended")
              : "";

  async function onAction(id: string) {
    if (id === "file.quit") setDialog("quit");
    else if (id === "file.endShift") {
      await api.endShift();
      await reload();
    } else if (id === "view.lang.az" || id === "view.lang.ru" || id === "view.lang.en") {
      await api.setLanguage(id.slice(-2));
      await reload();
    } else if (id === "help.checkUpdate") {
      const update = await api.checkForUpdates();
      setNotice(update.available ? `${tr("update.available")}: ${update.version}` : tr("update.none"));
    } else if (id === "help.applyUpdate") {
      if (snap.profile !== "MANAGER") setNotice(tr("update.manager"));
      else {
        try {
          await api.applyUpdate();
          setNotice(tr("update.applied"));
        } catch {
          setNotice(tr("update.none"));
        }
      }
    } else if (id.startsWith("settings.") || id.startsWith("devices.") || id === "help.about") setDialog(id);
  }

  const tabs =
    snap.profile === "KDS"
      ? [{ id: "kds", label: tr("tabs.kds") }]
      : [
          { id: "hall", label: tr("tabs.hall") },
          { id: "checks", label: tr("tabs.checks"), count: floor?.tickets.filter((row) => row.status === "OPEN").length ?? 0 },
          { id: "payments", label: tr("tabs.payments") },
          ...(snap.profile === "MANAGER" || snap.profile === "CASHIER" ? [{ id: "shift", label: tr("tabs.shift") }] : []),
        ];

  return (
    <div className="shell-frame">
      {snap.kiosk ? null : <MenuBar menus={menusFor(snap.phase)} tr={tr} onAction={(id) => void onAction(id)} loginMode={snap.phase !== "ready"} />}
      {snap.versionMismatch ? <VersionBanner kind="client" text={tr("banner.update")} /> : null}
      {snap.serverOlder ? <VersionBanner kind="server" text={tr("banner.serverOld")} /> : null}
      <div className="shell-frame__main">
        {snap.phase === "ready" && !snap.kiosk ? (
          <>
            <Toolbar items={[{ id: "printers", label: tr("shell.settings.printers"), onClick: () => setDialog("settings.printers") }]} />
            <ShellTabs
              tabs={tabs}
              active={tab}
              onChange={(id) => {
                setTab(id);
                setTicketId("");
                setPaying(false);
              }}
            />
          </>
        ) : null}
        <main className="desk-main desk-panel" role="tabpanel" id={`panel-${tab}`}>
          {errorText ? <p role="alert">{errorText}</p> : null}
          {snap.kitchenAlert ? <p role="alert">{tr("kitchen.down")}</p> : null}
          {snap.phase === "connect" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void api.connectOrg(code).then(reload);
              }}
            >
              <h1>{tr("connect.title")}</h1>
              <label>
                {tr("connect.code")}
                <input aria-label={tr("connect.code")} value={code} onChange={(e) => setCode(e.target.value)} />
              </label>
              <button className="shell-btn shell-btn--primary" type="submit">
                {tr("connect.submit")}
              </button>
            </form>
          ) : null}
          {snap.phase === "login" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void api.login(login, password).then(reload);
              }}
            >
              <h1>{tr("login.title")}</h1>
              <label>
                {tr("login.user")}
                <input aria-label={tr("login.user")} value={login} onChange={(e) => setLogin(e.target.value)} />
              </label>
              <label>
                {tr("login.password")}
                <input aria-label={tr("login.password")} type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
              <button className="shell-btn shell-btn--primary" type="submit">
                {tr("login.submit")}
              </button>
            </form>
          ) : null}
          {snap.phase === "pending" ? <h1>{tr("pending.title")}</h1> : null}
          {snap.phase === "ready" && floor ? (
            ticketId && floor.tickets.find((row) => row.id === ticketId) ? (
              (() => {
                const current = floor.tickets.find((row) => row.id === ticketId) as Ticket;
                if (current.status !== "OPEN") {
                  return (
                    <ClosedCheckPanel
                      api={api}
                      snap={snap}
                      ticket={current}
                      tr={tr}
                      onDone={reload}
                      onUnbound={() => {
                        setPreviewKind("receipt");
                        setDialog("printer.unbound");
                      }}
                    />
                  );
                }
                if (paying) {
                  return (
                    <PaymentPanel
                      api={api}
                      snap={snap}
                      ticket={current}
                      tr={tr}
                      onDone={async () => {
                        setPaying(false);
                        await reload();
                      }}
                      onUnbound={() => {
                        setPreviewKind("receipt");
                        setDialog("printer.unbound");
                      }}
                    />
                  );
                }
                return (
              <TicketPanel
                floor={floor}
                ticket={current}
                kiosk={snap.kiosk}
                tr={tr}
                onAdd={async (item, qty, mods, notes, seat, course, portion) => {
                  await api.addLine(ticketId, item.plu, qty, portion, JSON.stringify(mods), notes, seat, course);
                  await reload();
                }}
                onFire={async (course) => {
                  await api.fireCourse(ticketId, course);
                  await reload();
                }}
                onVoid={async (lineId, reason) => {
                  await api.voidLine(ticketId, lineId, reason);
                  await reload();
                }}
                onDiscount={async (percent) => {
                  await api.discount(ticketId, percent);
                  await reload();
                }}
                onPrecheck={() => startPrecheck(ticketId, Boolean(current.precheck))}
                onMove={async (tableId) => {
                  if (!tableId) return;
                  await api.moveTable(ticketId, tableId);
                  await reload();
                }}
                onMerge={async (sourceId) => {
                  if (!sourceId) return;
                  await api.mergeTables(ticketId, sourceId);
                  await reload();
                }}
                onPay={() => setPaying(true)}
                onReprintKitchen={async () => {
                  await api.reprintKitchen(ticketId);
                  await reload();
                }}
              />
                );
              })()
            ) : tab === "checks" && !snap.kiosk ? (
              <div>
                <input
                  ref={(node) => {
                    searchRef.current = node;
                  }}
                  aria-label={tr("checks.search")}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <select aria-label={tr("checks.hall")} value={hallFilter} onChange={(e) => setHallFilter(e.target.value)}>
                  <option value="">{tr("checks.all")}</option>
                  {floor.halls.map((hall) => (
                    <option key={hall.id} value={hall.id}>
                      {hall.name}
                    </option>
                  ))}
                </select>
                <select aria-label={tr("checks.waiter")} value={waiterFilter} onChange={(e) => setWaiterFilter(e.target.value)}>
                  <option value="">{tr("checks.all")}</option>
                  {[...new Set(floor.tickets.map((row) => row.waiter).filter(Boolean))].map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <select aria-label={tr("checks.status")} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="">{tr("checks.all")}</option>
                  <option value="OCCUPIED">{tr("table.OCCUPIED")}</option>
                  <option value="PRECHECK">{tr("table.PRECHECK")}</option>
                </select>
                <ChecksTable tickets={floor.tickets} hall={hallFilter} waiter={waiterFilter} status={statusFilter} query={search} tr={tr} onOpen={(ticket) => setTicketId(ticket.id)} />
              </div>
            ) : tab === "payments" && !snap.kiosk ? (
              <PaymentsBoard tickets={floor.tickets} tr={tr} onOpen={(ticket) => setTicketId(ticket.id)} />
            ) : (tab === "kds" || snap.profile === "KDS") && !snap.kiosk ? (
              <KdsBoard
                lines={kds}
                tr={tr}
                onBump={async (lineId, status) => {
                  await api.bumpKds(lineId, status);
                  setKds(await api.listKds());
                }}
              />
            ) : tab === "shift" && !snap.kiosk ? (
              <div>
                <p>{`${tr("status.fiscal")}: ${snap.fiscal}`}</p>
                {snap.shiftFiscalNote ? <p>{`${tr("pay.shiftNote")}: ${snap.shiftFiscalNote}`}</p> : null}
                {snap.fiscalWarning ? <p role="status">{tr("pay.fiscalWarn")}</p> : null}
                <ShiftBoard api={api} snap={snap} tr={tr} onOutbox={() => setDialog("devices.outbox")} onUnbound={() => setDialog("printer.unbound")} />
              </div>
            ) : (
              <div>
                {snap.kiosk ? (
                  <>
                    <button
                      type="button"
                      style={{ minHeight: 56 }}
                      onClick={() => void api.listStaff().then((rows) => {
                        setStaff(rows);
                        setStaffId(rows[0]?.id ?? "");
                        setDialog("kiosk.switch");
                      })}
                    >
                      {tr("kiosk.switch")}
                    </button>
                    <button type="button" style={{ minHeight: 56 }} onClick={() => setDialog("kiosk.pin")}>
                      {tr("kiosk.quit")}
                    </button>
                  </>
                ) : null}
                <button type="button" onClick={() => void api.quickCheck().then(async (id) => { setTicketId(id); await reload(); })}>
                  {tr("ticket.quick")}
                </button>
                <HallBoard floor={floor} tr={tr} onOpen={(table) => void openTable(table)} />
                {floor.conflicts.length > 0 ? (
                  <button type="button" onClick={() => setDialog("table.conflict")}>
                    {tr("conflict.title")}
                  </button>
                ) : null}
              </div>
            )
          ) : null}
          {notice ? <p>{notice}</p> : null}
        </main>
      </div>
      <StatusBar
        items={[
          { id: "server", tone: snap.offline ? "warn" : snap.baseURL ? "ok" : "idle", label: snap.offline ? tr("status.offline") : tr("status.server"), title: snap.baseURL || tr("status.server") },
          { id: "shift", tone: "ok", label: tr("status.shift"), title: tr("tabs.shift"), onClick: () => setTab("shift") },
          { id: "policy", tone: snap.policyAt ? "ok" : "idle", label: tr("status.policy"), title: snap.policyAt || tr("status.policy") },
          { id: "outbox", tone: snap.outbox > 0 ? "warn" : "ok", label: `${tr("status.outbox")}: ${snap.outbox}`, title: tr("shell.devices.outbox"), onClick: () => setDialog("devices.outbox") },
          { id: "fiscal", tone: snap.fiscal === "NOT_CONFIGURED" ? "warn" : "ok", label: `${tr("status.fiscal")}: ${snap.fiscal}`, title: snap.fiscal },
          {
            id: "printers",
            tone: snap.printUnknown || (snap.printersTotal > 0 && snap.printersReady < snap.printersTotal) ? "bad" : "ok",
            label: `${tr("status.printers")} ${snap.printersReady}/${snap.printersTotal}`,
            title: tr("shell.devices.queue"),
            onClick: () => setDialog("devices.queue"),
          },
        ]}
      />
      {dialog === "quit" ? (
        <DialogFrame title={tr("quit.confirm")} labels={{ ok: tr("shell.ok"), cancel: tr("shell.cancel") }} onCancel={() => setDialog(null)} onSubmit={() => void api.beginQuit()}>
          <p>{tr("quit.confirm")}</p>
          {snap.outbox > 0 ? <p>{`${tr("quit.outbox")}: ${snap.outbox}`}</p> : null}
        </DialogFrame>
      ) : null}
      {dialog === "settings.program" ? (
        <DialogFrame title={tr("shell.settings.program")} labels={labels} onCancel={() => setDialog(null)} onSubmit={() => setDialog(null)}>
          <EnumSelect label={tr("program.language")} value={snap.language} options={["az", "ru", "en"]} onChange={(lang) => void api.setLanguage(lang).then(reload)} />
          <Toggle label={tr("program.sound")} checked={sound} onChange={setSound} />
          <NumberSpinner label={tr("program.scale")} value={scale} min={100} max={150} onChange={setScale} />
          <TimezoneSelect label={tr("program.zone")} value={zone} onChange={setZone} />
          <DatePanel label={tr("program.zone")} value={day} onChange={setDay} />
        </DialogFrame>
      ) : null}
      {dialog === "settings.connection" ? (
        <DialogFrame title={tr("shell.settings.connection")} labels={labels} onCancel={() => setDialog(null)} onSubmit={() => setDialog(null)}>
          <p>{snap.baseURL}</p>
          <Toggle label={tr("connection.tech")} checked={snap.technicalMode} onChange={(on) => void api.setTechnicalMode(on).then(reload)} />
          {snap.technicalMode ? (
            <UrlField label={tr("connection.server")} value={manual} onChange={setManual} />
          ) : (
            <p>{tr("connect.techRequired")}</p>
          )}
          <button type="button" className="shell-btn" onClick={() => setDialog("settings.printers")}>
            {tr("shell.settings.printers")}
          </button>
        </DialogFrame>
      ) : null}
      {dialog === "settings.printers" || dialog === "devices.printers" ? (
        <PrintersDialog
          api={api}
          snap={snap}
          tr={tr}
          labels={labels}
          onClose={() => setDialog(null)}
          onSaved={async (text) => {
            setNotice(text);
            await reload();
          }}
        />
      ) : null}
      {dialog === "help.about" ? (
        <DialogFrame title={tr("about.title")} labels={{ ok: tr("shell.close"), cancel: tr("shell.cancel") }} onCancel={() => setDialog(null)}>
          <p>{`${tr("about.version")}: ${snap.version}`}</p>
          <p>{snap.deviceId}</p>
          <p>{snap.outletName}</p>
          <p>{`${tr("about.policy")}: ${snap.switches["fiscal.cashlessEntryMode"] ?? ""}`}</p>
        </DialogFrame>
      ) : null}
      {dialog === "devices.outbox" ? (
        <DialogFrame title={tr("shell.devices.outbox")} labels={{ ok: tr("shell.close"), cancel: tr("shell.cancel") }} onCancel={() => setDialog(null)}>
          <p>{snap.outbox === 0 ? tr("outbox.empty") : String(snap.outbox)}</p>
          <button type="button" className="shell-btn" onClick={() => void api.retryOutbox().then(reload)}>
            {tr("outbox.retry")}
          </button>
        </DialogFrame>
      ) : null}
      {dialog === "printer.unbound" ? (
        <DialogFrame title={tr("print.unbound")} labels={labels} onCancel={() => setDialog(null)} onSubmit={() => setDialog(null)}>
          <p>{tr("print.unbound")}</p>
          <button type="button" className="shell-btn" onClick={() => void api.bindLocalPrinter("Adisyon", 80).then(() => (ticketId ? startPrecheck(ticketId, false) : undefined))}>
            {tr("print.other")}
          </button>
          <button
            type="button"
            className="shell-btn"
            onClick={() => void (previewKind === "receipt" ? api.previewReceipt(ticketId) : api.previewPrecheck(ticketId)).then(setPreview)}
          >
            {tr("print.preview")}
          </button>
          {preview ? <pre>{preview}</pre> : null}
        </DialogFrame>
      ) : null}
      {dialog === "table.conflict" && floor ? (
        <DialogFrame title={tr("conflict.title")} labels={{ ok: tr("shell.close"), cancel: tr("shell.cancel") }} onCancel={() => setDialog(null)}>
          {floor.conflicts.map((row) => (
            <p key={row.clientOpId}>{`${row.tableId}: ${row.localJson} / ${row.remoteJson}`}</p>
          ))}
        </DialogFrame>
      ) : null}
      {dialog === "kiosk.pin" ? (
        <DialogFrame title={tr("kiosk.pin")} labels={labels} onCancel={() => setDialog(null)} onSubmit={() => void api.unlockManagerPin(staffId || "mgr", pin).then(() => api.beginQuit())}>
          <p>{tr("kiosk.locked")}</p>
          <input aria-label={tr("kiosk.pin")} value={pin} onChange={(e) => setPin(e.target.value)} />
        </DialogFrame>
      ) : null}
      {dialog === "kiosk.switch" ? (
        <DialogFrame
          title={tr("kiosk.switch")}
          labels={labels}
          onCancel={() => setDialog(null)}
          onSubmit={() => void api.switchWaiterPin(staffId, pin).then(() => setDialog(null)).then(reload)}
        >
          <select aria-label={tr("kiosk.switch")} value={staffId} onChange={(e) => setStaffId(e.target.value)}>
            {staff.map((row) => (
              <option key={row.id} value={row.id}>
                {row.fullName}
              </option>
            ))}
          </select>
          <input aria-label={tr("kiosk.waiterPin")} value={pin} onChange={(e) => setPin(e.target.value)} />
        </DialogFrame>
      ) : null}
      {dialog === "devices.queue" ? <PrintQueueDialog api={api} snap={snap} tr={tr} onClose={() => setDialog(null)} /> : null}
      {dialog === "devices.journal" ? (
        <DialogFrame title={tr("shell.devices.journal")} labels={{ ok: tr("shell.close"), cancel: tr("shell.cancel") }} onCancel={() => setDialog(null)}>
          {(snap.journal ?? []).length === 0 ? <p>{tr("journal.empty")}</p> : null}
          <ul>
            {(snap.journal ?? []).map((row) => (
              <li key={row.code}>{`${row.code} ×${row.count}`}</li>
            ))}
          </ul>
        </DialogFrame>
      ) : null}
    </div>
  );
}
