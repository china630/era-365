import { useEffect, useState } from "react";
import { MenuBar } from "@era/desktop-shell/shell/MenuBar";
import { ShellTabs } from "@era/desktop-shell/shell/ShellTabs";
import { StatusBar, VersionBanner } from "@era/desktop-shell/shell/StatusBar";
import { Toolbar } from "@era/desktop-shell/shell/Toolbar";
import { DialogFrame } from "@era/desktop-shell/dialogs/DialogFrame";
import { EnumSelect, HostPortField, NumberSpinner, PrinterSelect, TimezoneSelect, Toggle, UrlField } from "@era/desktop-shell/dialogs/settingsControls";
import { DatePanel } from "@era/desktop-shell/dialogs/DatePanel";
import type { DesktopApi, Snapshot } from "../bindings/types";
import { translate } from "../i18n";
import { menusFor } from "./menus";

const empty: Snapshot = {
  version: "0.1.0",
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
  const [printer, setPrinter] = useState("Adisyon");
  const [width, setWidth] = useState("80");
  const [host, setHost] = useState("");
  const [port, setPort] = useState(9100);
  const [notice, setNotice] = useState("");
  const [day, setDay] = useState("2026-12-11");

  async function reload() {
    setSnap(await api.getSnapshot());
  }
  useEffect(() => {
    void reload();
  }, []);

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
    } else if (id.startsWith("settings.") || id.startsWith("devices.") || id === "help.about") setDialog(id);
  }

  const tabs =
    snap.profile === "KDS"
      ? [{ id: "kds", label: tr("tabs.kds") }]
      : [
          { id: "hall", label: tr("tabs.hall") },
          { id: "checks", label: tr("tabs.checks"), count: 0 },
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
            <ShellTabs tabs={tabs} active={tab} onChange={setTab} />
          </>
        ) : null}
        <main className="desk-main desk-panel" role="tabpanel" id={`panel-${tab}`}>
          {errorText ? <p role="alert">{errorText}</p> : null}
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
          {snap.phase === "ready" ? <p>{snap.kiosk ? tr("kiosk.locked") : tr("ready.stub")}</p> : null}
          {notice ? <p>{notice}</p> : null}
        </main>
      </div>
      <StatusBar
        items={[
          { id: "server", tone: snap.offline ? "warn" : snap.baseURL ? "ok" : "idle", label: snap.offline ? tr("status.offline") : tr("status.server"), title: snap.baseURL || tr("status.server") },
          { id: "policy", tone: snap.policyAt ? "ok" : "idle", label: tr("status.policy"), title: snap.policyAt || tr("status.policy") },
          { id: "outbox", tone: snap.outbox > 0 ? "warn" : "ok", label: `${tr("status.outbox")}: ${snap.outbox}`, title: tr("shell.devices.outbox"), onClick: () => setDialog("devices.outbox") },
          { id: "fiscal", tone: snap.fiscal === "NOT_CONFIGURED" ? "warn" : "ok", label: `${tr("status.fiscal")}: ${snap.fiscal}`, title: snap.fiscal },
          {
            id: "printers",
            tone: snap.printersTotal > 0 && snap.printersReady < snap.printersTotal ? "bad" : "ok",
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
        <DialogFrame
          title={tr("shell.settings.printers")}
          labels={labels}
          onCancel={() => setDialog(null)}
          onSubmit={() => {
            void api.printTestPage(printer, Number(width), "CP857").then(async () => {
              setNotice(tr("printers.sent"));
              await reload();
            });
          }}
        >
          {(snap.printers ?? []).length === 0 ? <p>{tr("printers.empty")}</p> : null}
          <ul>
            {(snap.printers ?? []).map((item) => (
              <li key={item.id}>{item.name}</li>
            ))}
          </ul>
          <PrinterSelect label={tr("status.printers")} value={printer} options={["Adisyon", "Kitchen"]} onChange={setPrinter} />
          <EnumSelect label={tr("program.scale")} value={width} options={["58", "80"]} onChange={setWidth} />
          <HostPortField label={tr("connection.server")} host={host} port={port} onHost={setHost} onPort={setPort} />
        </DialogFrame>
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
      {dialog === "devices.journal" || dialog === "devices.queue" ? (
        <DialogFrame title={tr(dialog === "devices.journal" ? "shell.devices.journal" : "shell.devices.queue")} labels={{ ok: tr("shell.close"), cancel: tr("shell.cancel") }} onCancel={() => setDialog(null)}>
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
