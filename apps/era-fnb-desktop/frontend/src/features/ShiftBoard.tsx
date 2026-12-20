import { useEffect, useState } from "react";
import type { DesktopApi, ShiftView, Snapshot } from "../bindings/types";

const emptyShift: ShiftView = {
  status: "NONE",
  shiftId: "",
  openedAt: "",
  openingCash: 0,
  expected: 0,
  counted: null,
  variance: null,
  cashSales: 0,
  cashInTotal: 0,
  dropsTotal: 0,
  reconcileMode: "DAILY_TOTAL",
  openTickets: 0,
  pendingHub: 0,
  salesTotal: 0,
  checkCount: 0,
  hotelNote: "",
  fiscalNote: "",
  tenders: [],
  waiters: [],
  halls: [],
  roomCharge: [],
  cardSlips: [],
  dayClose: null,
  offlineBlocked: false,
  outboxBlocked: false,
};

export function ShiftBoard({
  api,
  snap,
  tr,
  onOutbox,
  onUnbound,
}: {
  api: DesktopApi;
  snap: Snapshot;
  tr: (key: string) => string;
  onOutbox: () => void;
  onUnbound: () => void;
}) {
  const [shift, setShift] = useState<ShiftView>(emptyShift);
  const [opening, setOpening] = useState("0");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [counted, setCounted] = useState("");
  const [terminal, setTerminal] = useState("");
  const [slipCount, setSlipCount] = useState("0");
  const [witnessOpen, setWitnessOpen] = useState("");
  const [witnessCount, setWitnessCount] = useState("");
  const [chief, setChief] = useState("");
  const [accountant, setAccountant] = useState("");
  const [message, setMessage] = useState("");
  const canOpen = (snap.permissions ?? []).includes("api:shifts.open");
  const canClose = (snap.permissions ?? []).includes("api:shifts.close");
  const manager = snap.profile === "MANAGER";
  const blocked = snap.offline || shift.offlineBlocked;
  const zBlocked = blocked || snap.outbox > 0 || shift.outboxBlocked;

  async function reload() {
    setShift(await api.getShift());
  }
  useEffect(() => {
    void reload();
  }, [api, snap.switches["payments.bankSlipReconcileMode"], snap.outbox, snap.offline]);

  async function run(action: () => Promise<void>) {
    try {
      await action();
      setMessage("");
      await reload();
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      if (code === "printer_unbound") onUnbound();
      else if (code === "outbox_pending") setMessage(tr("shift.outboxBlock"));
      else if (code === "offline") setMessage(tr("shift.offline"));
      else if (code === "open_tickets") setMessage(tr("shift.openTickets"));
      else setMessage(tr("shift.failed"));
    }
  }

  return (
    <div className="shift-board">
      <h2>{tr("tabs.shift")}</h2>
      {blocked ? <p role="status">{tr("shift.offline")}</p> : null}
      {zBlocked && snap.outbox > 0 ? (
        <p role="status">
          {tr("shift.outboxBlock")}{" "}
          <button type="button" className="shell-btn" onClick={onOutbox}>
            {tr("shell.devices.outbox")}
          </button>
        </p>
      ) : null}
      {shift.status !== "OPEN" ? (
        <div>
          <p>{tr("shift.none")}</p>
          <label>
            {tr("shift.opening")}
            <input aria-label={tr("shift.opening")} value={opening} onChange={(e) => setOpening(e.target.value)} />
          </label>
          <button
            type="button"
            className="shell-btn shell-btn--primary"
            disabled={!canOpen || blocked}
            title={!canOpen ? tr("shift.noOpenRight") : blocked ? tr("shift.offline") : tr("shift.open")}
            onClick={() => void run(() => api.openCashShift(Number(opening) || 0))}
          >
            {tr("shift.open")}
          </button>
        </div>
      ) : (
        <div>
          <p>{`${tr("shift.openSince")}: ${shift.openedAt}`}</p>
          <p>{`${tr("shift.expected")}: ${shift.expected.toFixed(2)}`}</p>
          <p>{`${tr("shift.cashSales")}: ${shift.cashSales.toFixed(2)}`}</p>
          <p>{`${tr("shift.cashIn")}: ${shift.cashInTotal.toFixed(2)}`}</p>
          <p>{`${tr("shift.cashOut")}: ${shift.dropsTotal.toFixed(2)}`}</p>
          <p>{`${tr("shift.sales")}: ${shift.salesTotal.toFixed(2)} / ${shift.checkCount}`}</p>
          {shift.fiscalNote ? <p>{shift.fiscalNote === "Kassa qoşulmayıb" ? tr("shift.kassaOff") : shift.fiscalNote}</p> : null}
          {shift.hotelNote ? <p>{tr("shift.hotelFiscal")}</p> : null}
          <Slice title={tr("shift.tenders")} rows={shift.tenders} />
          <Slice title={tr("shift.waiters")} rows={shift.waiters} />
          <Slice title={tr("shift.halls")} rows={shift.halls} />
          <Slice title={tr("shift.rooms")} rows={shift.roomCharge} />
          <label>
            {tr("shift.amount")}
            <input aria-label={tr("shift.amount")} value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label>
            {tr("shift.note")}
            <input aria-label={tr("shift.note")} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button type="button" className="shell-btn" disabled={!canClose || blocked} title={!canClose ? tr("shift.noCloseRight") : tr("shift.cashIn")} onClick={() => void run(() => api.cashMove("IN", Number(amount) || 0, note))}>
            {tr("shift.cashIn")}
          </button>
          <button type="button" className="shell-btn" disabled={!canClose || blocked} title={!canClose ? tr("shift.noCloseRight") : tr("shift.cashOut")} onClick={() => void run(() => api.cashMove("OUT", Number(amount) || 0, note))}>
            {tr("shift.cashOut")}
          </button>
          <button type="button" className="shell-btn" disabled={blocked} title={blocked ? tr("shift.offline") : tr("shift.xReport")} onClick={() => void run(async () => { await api.printXReport(false); })}>
            {tr("shift.xReport")}
          </button>
          <label>
            {tr("shift.counted")}
            <input aria-label={tr("shift.counted")} value={counted} onChange={(e) => setCounted(e.target.value)} />
          </label>
          <button
            type="button"
            className="shell-btn"
            disabled={!canClose || zBlocked}
            title={!canClose ? tr("shift.noCloseRight") : zBlocked ? (snap.outbox > 0 ? tr("shift.outboxBlock") : tr("shift.offline")) : tr("shift.zReport")}
            onClick={() => void run(async () => { await api.closeCashShift(Number(counted) || 0); })}
          >
            {tr("shift.zReport")}
          </button>
          <p>{`${tr("shift.reconcile")}: ${shift.reconcileMode}`}</p>
          <label>
            {tr("shift.terminalTotal")}
            <input aria-label={tr("shift.terminalTotal")} value={terminal} onChange={(e) => setTerminal(e.target.value)} />
          </label>
          {shift.reconcileMode === "PER_SLIP" ? (
            <div>
              <p>{tr("shift.perSlip")}</p>
              <label>
                {tr("shift.slipCount")}
                <input aria-label={tr("shift.slipCount")} value={slipCount} onChange={(e) => setSlipCount(e.target.value)} />
              </label>
              <ul>
                {shift.cardSlips.map((slip) => (
                  <li key={slip.id}>{`${slip.amountAzn.toFixed(2)} ${slip.operationRef || tr("shift.optionalRef")}`}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p>{tr("shift.dailyTotal")}</p>
          )}
          <button type="button" className="shell-btn" disabled={!canClose || blocked} onClick={() => void run(() => api.saveCardSettlement(Number(terminal) || 0, Number(slipCount) || 0, "[]"))}>
            {tr("shift.saveSettlement")}
          </button>
          {manager ? (
            <div>
              <h3>{tr("shift.dayClose")}</h3>
              <label>
                {tr("shift.witnessOpen")}
                <input aria-label={tr("shift.witnessOpen")} value={witnessOpen} onChange={(e) => setWitnessOpen(e.target.value)} />
              </label>
              <label>
                {tr("shift.witnessCount")}
                <input aria-label={tr("shift.witnessCount")} value={witnessCount} onChange={(e) => setWitnessCount(e.target.value)} />
              </label>
              <label>
                {tr("shift.chief")}
                <input aria-label={tr("shift.chief")} value={chief} onChange={(e) => setChief(e.target.value)} />
              </label>
              <label>
                {tr("shift.accountant")}
                <input aria-label={tr("shift.accountant")} value={accountant} onChange={(e) => setAccountant(e.target.value)} />
              </label>
              <button
                type="button"
                className="shell-btn shell-btn--primary"
                disabled={zBlocked}
                title={zBlocked ? tr("shift.outboxBlock") : tr("shift.printDay")}
                onClick={() =>
                  void run(async () => {
                    await api.saveDayClose(
                      JSON.stringify({
                        shiftOpenWitness: witnessOpen,
                        countWitness: witnessCount,
                        chiefCashierName: chief,
                        accountantName: accountant,
                      }),
                      false,
                    );
                  })
                }
              >
                {tr("shift.printDay")}
              </button>
            </div>
          ) : (
            <p>{tr("shift.managerOnly")}</p>
          )}
        </div>
      )}
      {message ? <p role="alert">{message}</p> : null}
    </div>
  );
}

function Slice({ title, rows }: { title: string; rows: { name: string; total: number }[] }) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h3>{title}</h3>
      <ul>
        {rows.map((row) => (
          <li key={row.name}>{`${row.name}: ${row.total.toFixed(2)}`}</li>
        ))}
      </ul>
    </section>
  );
}
