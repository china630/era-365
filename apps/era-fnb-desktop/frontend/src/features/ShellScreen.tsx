import { useEffect, useRef, useState } from "react";
import { ChefHat, CreditCard, LayoutGrid, Receipt, Settings, Wallet } from "lucide-react";
import type { DesktopApi, FloorView, KdsLine, Snapshot, TableView, Ticket } from "../bindings/types";
import { translate } from "../i18n";
import { bakuClock } from "../ui/baku";
import { APP_SHELL_CLASS } from "../ui/tokens";
import { Button, Card, Field, Input, Modal, Pill, Select, SubmitButton } from "../ui/primitives";
import { StaffPinLoginForm } from "../ui/StaffPinLoginForm";
import { HallScreen } from "./HallScreen";
import { ElektraTill } from "./ElektraTill";
import { readPosUiMode, writePosUiMode, type PosUiMode } from "../ui/posUiMode";
import { ChecksScreen } from "./ChecksScreen";
import { ClosedCheckPanel } from "./ClosedCheckPanel";
import { PaymentsBoard } from "./PaymentsBoard";
import { KdsBoard } from "./KdsBoard";
import { ShiftBoard } from "./ShiftBoard";
import { ShiftStrip } from "./ShiftStrip";
import { DevicesScreen } from "./DevicesScreen";
import { useAccessCardWedge } from "../domain/useAccessCardWedge";
import { ticketHasSendableUnsent } from "../domain/kitchenSend";
import { blocksCashierChrome, isKitchenUser, staffRestorePending, staffSessionReady } from "../domain/staffSession";
import { useStaffRestorePolling } from "../domain/useStaffRestorePolling";

const empty: Snapshot = {
  version: "0.1.4",
  language: "az",
  phase: "connect",
  orgCode: "",
  baseURL: "",
  errorCode: "",
  errorDetail: "",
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
  staffName: "",
  staffRestorePending: false,
  deviceId: "",
};

const NAV = [
  { id: "hall", key: "tabs.hall", icon: LayoutGrid },
  { id: "checks", key: "tabs.checks", icon: Receipt },
  { id: "payments", key: "tabs.payments", icon: CreditCard },
  { id: "kds", key: "tabs.kds", icon: ChefHat },
  { id: "shift", key: "tabs.shift", icon: Wallet },
  { id: "devices", key: "tabs.devices", icon: Settings },
] as const;

export function ShellScreen({ api }: { api: DesktopApi }) {
  const [snap, setSnap] = useState<Snapshot>(empty);
  const [dialog, setDialog] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [tab, setTab] = useState("hall");
  const [scale, setScale] = useState(100);
  const [sound, setSound] = useState(true);
  const [notice, setNotice] = useState("");
  const [floor, setFloor] = useState<FloorView | null>(null);
  const [ticketId, setTicketId] = useState("");
  const [search, setSearch] = useState("");
  const [hallFilter, setHallFilter] = useState("");
  const [waiterFilter, setWaiterFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [preview, setPreview] = useState("");
  const [staffLogin, setStaffLogin] = useState("");
  const [staffPin, setStaffPin] = useState("");
  const [staffPinBusy, setStaffPinBusy] = useState(false);
  const [staffPinError, setStaffPinError] = useState("");
  const [managerLogin, setManagerLogin] = useState("");
  const [managerPin, setManagerPin] = useState("");
  const [staffId, setStaffId] = useState("");
  const [staff, setStaff] = useState<{ id: string; fullName: string; hasAccessCard?: boolean; accessCardLast4?: string | null }[]>([]);
  const [staffName, setStaffName] = useState("");
  const [switchPending, setSwitchPending] = useState(false);
  const [paying, setPaying] = useState(false);
  const [previewKind, setPreviewKind] = useState<"precheck" | "receipt">("precheck");
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [kds, setKds] = useState<KdsLine[]>([]);
  const [kdsStation, setKdsStation] = useState("");
  const [clock, setClock] = useState(bakuClock());
  const [uiMode, setUiMode] = useState<PosUiMode>("elektra");
  const [outletPicked, setOutletPicked] = useState(false);
  const [devicesTab, setDevicesTab] = useState<"printers" | "queue" | "outbox" | "connection" | "prefs">("printers");
  const seenKds = useRef(new Set<string>());
  const conflictDismissed = useRef(false);
  const reloadGen = useRef(0);

  function mapStaffPinError(code: string) {
    switch (code) {
      case "pin_locked":
        return tr("staff.error.locked");
      case "network":
        return tr("staff.error.network");
      case "session_expired":
        return tr("staff.error.session");
      case "forbidden":
      case "manager_required":
        return tr("staff.error.forbidden");
      case "server_error":
        return tr("staff.error.server");
      case "terminal_no_outlet":
        return tr("staff.error.noOutlet");
      default:
        return tr("staff.error.invalid");
    }
  }

  async function applyStaffLanding(next: Snapshot) {
    setTicketId("");
    setPaying(false);
    setOutletPicked(false);
    if (isKitchenUser(next)) {
      setTab("kds");
      setKds(await api.listKds());
    } else {
      setTab("hall");
    }
  }

  function openStaffSwitchFlow(floorView: FloorView | null = floor) {
    setStaffPinError("");
    if (ticketHasSendableUnsent(floorView, ticketId)) setDialog("staff.switch.unsent");
    else {
      setStaffLogin("");
      setStaffPin("");
      setDialog("kiosk.switch");
    }
  }

  async function sendUnsentAndOpenSwitch() {
    if (!ticketId || !ticketHasSendableUnsent(floor, ticketId)) {
      openStaffSwitchFlow(floor);
      return;
    }
    setSwitchPending(true);
    setStaffPinError("");
    try {
      await api.fireUnsentItems(ticketId);
      const nextFloor = await api.getFloor();
      setFloor(nextFloor);
      if (ticketHasSendableUnsent(nextFloor, ticketId)) {
        setStaffPinError(tr("staff.switch.fireFailed"));
        return;
      }
      setDialog(null);
      openStaffSwitchFlow(nextFloor);
    } catch {
      setStaffPinError(tr("staff.error.server"));
    } finally {
      setSwitchPending(false);
    }
  }

  async function completeStaffPinLogin(clearFields: boolean) {
    setStaffPinBusy(true);
    setStaffPinError("");
    try {
      await api.staffPinLogin(staffLogin, staffPin);
      if (clearFields) {
        setStaffLogin("");
        setStaffPin("");
      }
      setDialog(null);
      await reload();
      await applyStaffLanding(await api.getSnapshot());
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setStaffPinError(mapStaffPinError(code));
      setStaffPin("");
    } finally {
      setStaffPinBusy(false);
    }
  }

  async function reload(opts?: { fromPoll?: boolean }) {
    const gen = ++reloadGen.current;
    const next = await api.getSnapshot();
    if (gen !== reloadGen.current) return;
    setSnap(next);
    setStaffName(next.staffName ?? "");
    if (next.staffAuthError === "session_expired") {
      setStaffPinError(translate(next.language, "staff.error.session"));
      setDialog(null);
      setTicketId("");
      setPaying(false);
      setKds([]);
      setFloor(null);
    }
    if (next.phase === "ready" && staffSessionReady(next)) {
      const nextFloor = await api.getFloor();
      setFloor(nextFloor);
      if (nextFloor.conflicts.length > 0 && !conflictDismissed.current && !opts?.fromPoll) {
        setDialog("table.conflict");
      }
      if (isKitchenUser(next)) setKds(await api.listKds());
      else if (opts?.fromPoll) {
        /* keep cashier floor; do not reset KDS list on poll */
      }
      const canRoster =
        next.permissions?.includes("api:labor.roster.write") || next.permissions?.includes("api:staff.pin");
      if (canRoster) {
        try {
          const people = await api.listStaff();
          setStaff(people);
        } catch {
          setStaff([]);
        }
      } else {
        setStaff([]);
      }
    }
  }
  const { showRestoreActions, restoreBusy, retryRestore } = useStaffRestorePolling(api, snap, reload, applyStaffLanding);

  async function signInAgainFromRestore() {
    await api.endShift();
    setStaffLogin("");
    setStaffPin("");
    setStaffPinError("");
    await reload();
  }

  useEffect(() => {
    setUiMode(readPosUiMode());
    void (async () => {
      await reload();
      const initial = await api.getSnapshot();
      if (initial.phase === "ready") {
        try {
          await api.syncStaffSession();
        } catch {
          /* transient; reload still refreshes phase */
        }
        await reload();
      }
    })();
  }, []);
  useAccessCardWedge({
    enabled: snap.phase === "staff" || snap.phase === "ready",
    mode: dialog === "kiosk.switch" || dialog === "staff.bind" || snap.phase === "staff" ? "always" : "idle-screen",
    onCard: (payload) => {
      if (dialog === "staff.bind" && staffId) {
        void api.bindStaffCard(staffId, payload).then(() => {
          setDialog(null);
          return reload();
        });
        return;
      }
      void api.switchWaiterCard(payload).then(async () => {
        setStaffLogin("");
        setStaffPin("");
        setDialog(null);
        await reload();
        await applyStaffLanding(await api.getSnapshot());
      });
    },
  });
  useEffect(() => {
    if (!staffSessionReady(snap)) return;
    let idleTimer = window.setTimeout(() => {
      void api.endShift().then(() => {
        setStaffLogin("");
        setStaffPin("");
        return reload();
      });
    }, 5 * 60 * 1000);
    const reset = () => {
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        void api.endShift().then(() => {
          setStaffLogin("");
          setStaffPin("");
          return reload();
        });
      }, 5 * 60 * 1000);
    };
    window.addEventListener("pointerdown", reset);
    window.addEventListener("keydown", reset);
    return () => {
      window.clearTimeout(idleTimer);
      window.removeEventListener("pointerdown", reset);
      window.removeEventListener("keydown", reset);
    };
  }, [api, snap.phase, snap.staffRestorePending, snap.staffName]);
  useEffect(() => {
    if (!staffSessionReady(snap)) return;
    const timer = window.setInterval(() => {
      void api
        .syncStaffSession()
        .then(() => reload({ fromPoll: true }))
        .catch(() => reload({ fromPoll: true }));
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [api, snap.phase, snap.staffRestorePending, snap.staffName]);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(bakuClock()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!staffSessionReady(snap) || (!isKitchenUser(snap) && tab !== "kds")) return;
    const timer = window.setInterval(() => {
      void api.listKds().then(setKds);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [api, snap.phase, snap.profile, snap.staffRole, tab]);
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
      if (event.key === "Escape") setDialog(null);
      if (event.key === "F2") {
        event.preventDefault();
        void api.quickCheck().then(async (id) => {
          setTicketId(id);
          setTab("hall");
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
      if (event.ctrlKey && event.key >= "1" && event.key <= "6") {
        event.preventDefault();
        const next = NAV[Number(event.key) - 1];
        if (next) setTab(next.id);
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

  async function openTable(table: TableView, guests?: number) {
    if (table.ticketId) {
      setTicketId(table.ticketId);
      setPaying(false);
      return;
    }
    const id = await api.openTable(table.id, Math.max(1, guests ?? (table.seats > 0 ? 2 : 1)));
    setTicketId(id);
    await reload();
  }

  function switchMode(next: PosUiMode) {
    writePosUiMode(next);
    setUiMode(next);
    if (next === "elektra") setOutletPicked(false);
  }

  const tr = (key: string) => translate(snap.language, key);
  const errorText =
    snap.errorCode === "org_suspended"
      ? tr("connect.suspended")
      : snap.errorCode === "rate_limited"
        ? `${tr("connect.rate")} ${snap.retryAfter}`.trim()
        : snap.errorCode === "network"
          ? tr("connect.network")
          : snap.errorCode === "org_not_found"
            ? tr("connect.notFound")
            : snap.errorCode === "login_failed"
              ? tr("login.failed")
              : snap.errorCode === "no_server"
                ? tr("connect.network")
                : snap.statusReason === "device_revoked"
                  ? tr("connect.suspended")
                  : "";
  const errorDetailText =
    snap.errorDetail && snap.errorDetail !== "login_failed" && snap.errorDetail !== snap.errorCode
      ? snap.errorDetail
      : "";

  const current = floor?.tickets.find((row) => row.id === ticketId) as Ticket | undefined;
  const nav = NAV.filter((item) => {
    if (isKitchenUser(snap)) return item.id === "kds";
    if (item.id === "shift") return snap.profile === "MANAGER" || snap.profile === "CASHIER";
    return true;
  });

  return (
    <div className={APP_SHELL_CLASS} style={{ fontSize: `${(13 * scale) / 100}px` }}>
      {snap.versionMismatch ? <div className="bg-amber-50 px-4 py-2 text-[13px] text-amber-900">{tr("banner.update")}</div> : null}
      {snap.serverOlder ? <div className="bg-amber-50 px-4 py-2 text-[13px] text-amber-900">{tr("banner.serverOld")}</div> : null}
      {staffSessionReady(snap) && !snap.kiosk ? (
        <header className="flex h-16 items-center justify-between border-b border-[#D5DADF] bg-white px-4">
          <div className="flex items-center gap-3">
            <span className="text-base font-semibold text-[#2980B9]">{tr("shell.brand")}</span>
            <button
              type="button"
              className="rounded-full bg-[#EAF3FB] px-2.5 py-1 text-[13px] font-semibold text-[#2980B9]"
              onClick={() => {
                if (uiMode === "elektra") {
                  setOutletPicked(false);
                  setTicketId("");
                  setTab("hall");
                }
              }}
            >
              {snap.outletName || tr("elektra.pickOutlet")}
            </button>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="h-8 rounded-lg border border-[#D5DADF] bg-white px-2 text-[12px] font-semibold"
              onClick={() => switchMode(uiMode === "elektra" ? "classic" : "elektra")}
            >
              {uiMode === "elektra" ? tr("elektra.modeElektra") : tr("elektra.modeClassic")}
            </button>
            <span className="tabular-nums text-[13px]">{clock}</span>
            <span className="text-[13px]">{staffName}</span>
            <Button
              kind="secondary"
              className="min-h-8 h-8"
              onClick={() => openStaffSwitchFlow()}
            >
              {tr("kiosk.switch")}
            </Button>
            <div className="flex gap-1">
              {(["az", "ru", "en"] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  className={`h-8 rounded-lg px-2 text-[12px] font-semibold ${snap.language === lang ? "bg-[#2980B9] text-white" : "bg-[#F4F5F7] text-[#34495E]"}`}
                  onClick={() => void api.setLanguage(lang).then(() => reload())}
                >
                  {lang.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
        </header>
      ) : null}
      <div className="flex min-h-0 flex-1">
        {staffSessionReady(snap) && !snap.kiosk && !blocksCashierChrome(snap) ? (
          <nav className="flex w-[4.5rem] flex-col items-center gap-2 border-r border-[#D5DADF] bg-white py-3">
            {nav.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-label={tr(item.key)}
                  title={tr(item.key)}
                  className={`flex h-14 w-14 flex-col items-center justify-center rounded-xl ${active ? "bg-[#EAF3FB] text-[#2980B9]" : "text-[#7F8C8D] hover:bg-[#F4F5F7]"}`}
                  onClick={() => {
                    setTab(item.id);
                    if (item.id !== "hall" && item.id !== "checks") setTicketId("");
                    setPaying(false);
                  }}
                >
                  <Icon className="h-5 w-5" />
                  <span className="sr-only">{tr(item.key)}</span>
                </button>
              );
            })}
          </nav>
        ) : null}
        <main className="flex min-h-0 flex-1 flex-col overflow-auto p-3" role="tabpanel">
          {errorText ? (
            <p role="alert" className="mx-auto mb-2 max-w-md rounded-lg border border-[#E74C3C]/40 bg-[#FDEDEC] px-3 py-2 text-[13px] text-[#922B21]">
              {errorText}
              {errorDetailText ? <span className="mt-1 block text-[12px] opacity-90">{errorDetailText}</span> : null}
            </p>
          ) : null}
          {snap.kitchenAlert ? <p role="alert">{tr("kitchen.down")}</p> : null}
          {snap.phase === "connect" ? (
            <Card className="mx-auto mt-16 w-full max-w-md p-6">
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void api.connectOrg(code).then(() => reload()).catch(() => reload());
                }}
              >
                <h1 className="text-[18px] font-semibold">{tr("connect.title")}</h1>
                <Field label={tr("connect.code")}>
                  <Input aria-label={tr("connect.code")} value={code} onChange={(e) => setCode(e.target.value)} />
                </Field>
                <SubmitButton>{tr("connect.submit")}</SubmitButton>
                <Button kind="secondary" onClick={() => setDialog("quit")}>
                  {tr("shell.file.quit")}
                </Button>
              </form>
            </Card>
          ) : null}
          {snap.phase === "login" ? (
            <Card className="mx-auto mt-16 w-full max-w-md p-6">
              <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void api.login(login, password).then(() => reload()).catch(() => reload());
                }}
              >
                <h1 className="text-[18px] font-semibold">{tr("login.title")}</h1>
                <Field label={tr("login.user")}>
                  <Input aria-label={tr("login.user")} value={login} onChange={(e) => setLogin(e.target.value)} />
                </Field>
                <Field label={tr("login.password")}>
                  <Input aria-label={tr("login.password")} type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
                <SubmitButton>{tr("login.submit")}</SubmitButton>
              </form>
            </Card>
          ) : null}
          {snap.phase === "pending" ? (
            <Card className="mx-auto mt-16 w-full max-w-md p-6">
              <h1 className="text-[18px] font-semibold">{tr("pending.title")}</h1>
            </Card>
          ) : null}
          {snap.phase === "ready" && staffRestorePending(snap) ? (
            <Card className="mx-auto mt-16 w-full max-w-md p-6">
              <p className="text-center text-[14px] text-[#5C6A75]">
                {showRestoreActions ? tr("staff.restore.transient") : tr("staff.restore.loading")}
              </p>
              {showRestoreActions ? (
                <div className="mt-4 flex flex-col gap-2">
                  <Button kind="primary" disabled={restoreBusy} onClick={() => void retryRestore()}>
                    {tr("staff.restore.retry")}
                  </Button>
                  <Button kind="secondary" onClick={() => void signInAgainFromRestore()}>
                    {tr("staff.restore.signInAgain")}
                  </Button>
                </div>
              ) : null}
            </Card>
          ) : null}
          {snap.phase === "staff" ? (
            <Card className="mx-auto mt-16 w-full max-w-md p-6">
              <div className="mb-3 flex justify-end gap-1">
                {(["az", "ru", "en"] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    className={`h-8 rounded-lg px-2 text-[12px] font-semibold ${snap.language === lang ? "bg-[#2980B9] text-white" : "bg-[#F4F5F7] text-[#34495E]"}`}
                    onClick={() => void api.setLanguage(lang).then(() => reload())}
                  >
                    {lang.toUpperCase()}
                  </button>
                ))}
              </div>
              <h1 className="text-[18px] font-semibold">{tr("staff.login.title")}</h1>
              {snap.outletName ? <p className="text-[13px] text-[#5C6A75]">{snap.outletName}</p> : null}
              {staffPinError ? (
                <p role="alert" className="text-[13px] font-medium text-[#C0392B]">
                  {staffPinError}
                </p>
              ) : null}
              <StaffPinLoginForm
                tr={tr}
                loginLabel={tr("staff.login.login")}
                pinLabel={tr("staff.login.pin")}
                submitLabel={tr("staff.login.submit")}
                cardHint={tr("staff.login.cardHint")}
                busy={staffPinBusy}
                login={staffLogin}
                pin={staffPin}
                onLoginChange={setStaffLogin}
                onPinChange={setStaffPin}
                onSubmit={() => void completeStaffPinLogin(true)}
              />
            </Card>
          ) : null}
          {staffSessionReady(snap) && floor ? (
            current && current.status !== "OPEN" ? (
              <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_24rem]">
                <PaymentsBoard tickets={floor.tickets} tr={tr} onOpen={(ticket) => setTicketId(ticket.id)} />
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
              </div>
            ) : tab === "checks" && !snap.kiosk ? (
              <ChecksScreen
                floor={floor}
                search={search}
                hall={hallFilter}
                waiter={waiterFilter}
                status={statusFilter}
                selected={current && current.status === "OPEN" ? current : null}
                searchRef={(node) => {
                  searchRef.current = node;
                }}
                tr={tr}
                onSearch={setSearch}
                onHall={setHallFilter}
                onWaiter={setWaiterFilter}
                onStatus={setStatusFilter}
                onOpen={(ticket) => setTicketId(ticket.id)}
              />
            ) : tab === "payments" && !snap.kiosk ? (
              paying && current ? (
                <HallScreen
                  api={api}
                  snap={snap}
                  floor={floor}
                  ticket={current}
                  shiftStrip={null}
                  tr={tr}
                  paying
                  onOpenTable={openTable}
                  onTakeaway={async () => {
                    const id = await api.quickCheck();
                    setTicketId(id);
                    await reload();
                  }}
                  onAdd={async () => undefined}
                  onFire={async () => undefined}
                  onVoid={async () => undefined}
                  onDiscount={async () => undefined}
                  onPrecheck={async () => undefined}
                  onMove={async () => undefined}
                  onMerge={async () => undefined}
                  onPay={() => setPaying(true)}
                  onPaid={async () => {
                    setPaying(false);
                    await reload();
                  }}
                  onUnbound={() => {
                    setPreviewKind("receipt");
                    setDialog("printer.unbound");
                  }}
                />
              ) : (
                <PaymentsBoard tickets={floor.tickets} tr={tr} onOpen={(ticket) => setTicketId(ticket.id)} />
              )
            ) : (tab === "kds" || isKitchenUser(snap)) && !snap.kiosk ? (
              <KdsBoard
                lines={kds}
                tr={tr}
                sound={sound}
                onSound={setSound}
                station={kdsStation}
                onStation={setKdsStation}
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
                <ShiftBoard
                  api={api}
                  snap={snap}
                  tr={tr}
                  onOutbox={() => {
                    setDevicesTab("outbox");
                    setTab("devices");
                  }}
                  onUnbound={() => setDialog("printer.unbound")}
                />
              </div>
            ) : tab === "devices" && !snap.kiosk ? (
              <DevicesScreen
                api={api}
                snap={snap}
                tr={tr}
                sound={sound}
                scale={scale}
                onSound={setSound}
                onScale={setScale}
                onReload={reload}
                onNotice={setNotice}
                initialTab={devicesTab}
              />
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-2">
                {snap.phase === "ready" ? (
                  <div className="flex gap-2">
                    <Button
                      kind="secondary"
                      onClick={() => openStaffSwitchFlow()}
                    >
                      {tr("kiosk.switch")}
                    </Button>
                    <Button kind="secondary" onClick={() => setDialog("kiosk.pin")}>
                      {tr("kiosk.quit")}
                    </Button>
                  </div>
                ) : null}
                {uiMode === "elektra" && !snap.kiosk ? (
                <ElektraTill
                  api={api}
                  snap={snap}
                  floor={floor}
                  ticket={current && current.status === "OPEN" ? current : null}
                  staffName={staffName}
                  tr={tr}
                  paying={paying}
                  outletPicked={outletPicked}
                  onPickOutlet={() => setOutletPicked(true)}
                  onBackOutlets={() => {
                    setTicketId("");
                    setPaying(false);
                  }}
                  onOpenTable={openTable}
                  onTakeaway={async () => {
                    const id = await api.quickCheck();
                    setTicketId(id);
                    await reload();
                  }}
                  onQuickSale={async () => {
                    const id = await api.quickCheck();
                    setTicketId(id);
                    await reload();
                  }}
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
                  onPrecheck={() => startPrecheck(ticketId, Boolean(current?.precheck))}
                  onPay={() => setPaying(true)}
                  onPaid={async () => {
                    setPaying(false);
                    setTicketId("");
                    await reload();
                  }}
                  onUnbound={() => {
                    setPreviewKind("receipt");
                    setDialog("printer.unbound");
                  }}
                  onReload={reload}
                />
                ) : (
                <HallScreen
                  api={api}
                  snap={snap}
                  floor={floor}
                  ticket={current && current.status === "OPEN" ? current : null}
                  shiftStrip={<ShiftStrip api={api} snap={snap} tr={tr} onOpenShift={() => setTab("shift")} />}
                  tr={tr}
                  paying={paying}
                  onOpenTable={openTable}
                  onTakeaway={async () => {
                    const id = await api.quickCheck();
                    setTicketId(id);
                    await reload();
                  }}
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
                  onPrecheck={() => startPrecheck(ticketId, Boolean(current?.precheck))}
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
                  onPaid={async () => {
                    setPaying(false);
                    await reload();
                  }}
                  onUnbound={() => {
                    setPreviewKind("receipt");
                    setDialog("printer.unbound");
                  }}
                  onReprintKitchen={async () => {
                    await api.reprintKitchen(ticketId);
                    await reload();
                  }}
                />
                )}
                {floor.conflicts.length > 0 ? (
                  <Button kind="secondary" onClick={() => setDialog("table.conflict")}>
                    {tr("conflict.title")}
                  </Button>
                ) : null}
              </div>
            )
          ) : null}
          {notice ? <p>{notice}</p> : null}
        </main>
      </div>
      <footer className="shell-statusbar flex h-8 items-center gap-2 border-t border-[#D5DADF] bg-white px-3">
        <Pill tone={snap.offline ? "warn" : snap.baseURL ? "ok" : "idle"}>{snap.offline ? tr("status.offline") : tr("status.server")}</Pill>
        <Pill tone="ok" onClick={() => setTab("shift")}>
          {tr("status.shift")}
        </Pill>
        <Pill tone={snap.outbox > 0 ? "warn" : "ok"} onClick={() => setTab("devices")}>
          {`${tr("status.outbox")}: ${snap.outbox}`}
        </Pill>
        <Pill tone={snap.fiscal === "NOT_CONFIGURED" ? "warn" : "ok"}>{`${tr("status.fiscal")}: ${snap.fiscal}`}</Pill>
        <Pill
          tone={snap.printUnknown || (snap.printersTotal > 0 && snap.printersReady < snap.printersTotal) ? "bad" : "ok"}
          onClick={() => setTab("devices")}
        >
          {`${tr("status.printers")} ${snap.printersReady}/${snap.printersTotal}`}
        </Pill>
      </footer>
      {dialog === "quit" ? (
        <Modal
          title={tr("quit.confirm")}
          closeLabel={tr("shell.close")}
          onClose={() => setDialog(null)}
          footer={
            <>
              <Button kind="secondary" onClick={() => setDialog(null)}>
                {tr("shell.cancel")}
              </Button>
              <Button kind="primary" onClick={() => void api.beginQuit()}>
                {tr("shell.ok")}
              </Button>
            </>
          }
        >
          <p>{tr("quit.confirm")}</p>
          {snap.outbox > 0 ? <p>{`${tr("quit.outbox")}: ${snap.outbox}`}</p> : null}
        </Modal>
      ) : null}
      {dialog === "printer.unbound" ? (
        <Modal title={tr("print.unbound")} closeLabel={tr("shell.close")} onClose={() => setDialog(null)}>
          <p>{tr("print.unbound")}</p>
          <div className="mt-3 flex flex-col gap-2">
            <Button kind="secondary" onClick={() => void api.bindLocalPrinter("Adisyon", 80).then(() => (ticketId ? startPrecheck(ticketId, false) : undefined))}>
              {tr("print.other")}
            </Button>
            <Button
              kind="secondary"
              onClick={() => void (previewKind === "receipt" ? api.previewReceipt(ticketId) : api.previewPrecheck(ticketId)).then(setPreview)}
            >
              {tr("print.preview")}
            </Button>
            {preview ? <pre className="rounded-lg bg-[#F4F5F7] p-3 text-[13px]">{preview}</pre> : null}
          </div>
        </Modal>
      ) : null}
      {dialog === "table.conflict" && floor ? (
        <Modal
          title={tr("conflict.title")}
          closeLabel={tr("shell.close")}
          onClose={() => {
            conflictDismissed.current = true;
            setDialog(null);
          }}
        >
          {floor.conflicts.map((row) => (
            <p key={row.clientOpId}>{`${row.tableId}: ${row.localJson} / ${row.remoteJson}`}</p>
          ))}
        </Modal>
      ) : null}
      {dialog === "kiosk.pin" ? (
        <Modal
          title={tr("kiosk.pin")}
          closeLabel={tr("shell.close")}
          onClose={() => setDialog(null)}
          footer={
            <Button
              kind="primary"
              onClick={() =>
                void api
                  .unlockManagerPin(managerLogin, managerPin)
                  .then(() => api.beginQuit())
                  .catch((err) => setStaffPinError(mapStaffPinError(err instanceof Error ? err.message : "")))
              }
            >
              {tr("shell.ok")}
            </Button>
          }
        >
          <p>{tr("kiosk.locked")}</p>
          {staffPinError ? (
            <p role="alert" className="mb-2 text-[13px] font-medium text-[#C0392B]">
              {staffPinError}
            </p>
          ) : null}
          <StaffPinLoginForm
            tr={tr}
            loginLabel={tr("staff.login.login")}
            pinLabel={tr("staff.login.pin")}
            submitLabel={tr("shell.ok")}
            cardHint={tr("staff.login.cardHint")}
            busy={staffPinBusy}
            login={managerLogin}
            pin={managerPin}
            onLoginChange={(value) => {
              setManagerLogin(value);
              setStaffPinError("");
            }}
            onPinChange={(value) => {
              setManagerPin(value);
              setStaffPinError("");
            }}
            onSubmit={() =>
              void api
                .unlockManagerPin(managerLogin, managerPin)
                .then(() => api.beginQuit())
                .catch((err) => {
                  setStaffPinError(mapStaffPinError(err instanceof Error ? err.message : ""));
                  setManagerPin("");
                })
            }
          />
        </Modal>
      ) : null}
      {dialog === "staff.switch.unsent" ? (
        <Modal title={tr("kiosk.switch")} closeLabel={tr("shell.close")} onClose={() => setDialog(null)}>
          <p>{tr("staff.switch.unsent")}</p>
          {staffPinError ? (
            <p role="alert" className="mt-2 text-[13px] font-medium text-[#C0392B]">
              {staffPinError}
            </p>
          ) : null}
          <div className="mt-3 flex flex-col gap-2">
            <Button kind="primary" disabled={switchPending} onClick={() => void sendUnsentAndOpenSwitch()}>
              {tr("staff.switch.sendLeave")}
            </Button>
            <Button
              kind="secondary"
              disabled={switchPending}
              onClick={() => {
                setStaffLogin("");
                setStaffPin("");
                setStaffPinError("");
                setDialog("kiosk.switch");
              }}
            >
              {tr("staff.switch.leave")}
            </Button>
            <Button kind="secondary" disabled={switchPending} onClick={() => setDialog(null)}>
              {tr("staff.switch.stay")}
            </Button>
          </div>
        </Modal>
      ) : null}
      {dialog === "kiosk.switch" ? (
        <Modal title={tr("kiosk.switch")} closeLabel={tr("shell.close")} onClose={() => setDialog(null)}>
          {staffPinError ? (
            <p role="alert" className="mb-2 text-[13px] font-medium text-[#C0392B]">
              {staffPinError}
            </p>
          ) : null}
          <StaffPinLoginForm
            tr={tr}
            loginLabel={tr("staff.login.login")}
            pinLabel={tr("staff.login.pin")}
            submitLabel={tr("staff.login.submit")}
            cardHint={tr("staff.login.cardHint")}
            busy={staffPinBusy || switchPending}
            login={staffLogin}
            pin={staffPin}
            onLoginChange={(value) => {
              setStaffLogin(value);
              setStaffPinError("");
            }}
            onPinChange={(value) => {
              setStaffPin(value);
              setStaffPinError("");
            }}
            onSubmit={() => void completeStaffPinLogin(true)}
          />
        </Modal>
      ) : null}
    </div>
  );
}
