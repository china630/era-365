import { useEffect, useState } from "react";
import type { DesktopApi, ShiftView, Snapshot } from "../bindings/types";
import { Button, Card, Field, Input, List, ListItem } from "../ui/primitives";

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

  const tiles = [
    [tr("shift.opening"), shift.openingCash],
    [tr("shift.cashSales"), shift.cashSales],
    [tr("shift.cashOut"), shift.dropsTotal],
    [tr("shift.expected"), shift.expected],
    [tr("shift.counted"), shift.counted ?? 0],
    [tr("shift.variance"), shift.variance ?? 0],
  ] as const;

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-[18px] font-semibold">{tr("tabs.shift")}</h2>
      {blocked ? <p role="status">{tr("shift.offline")}</p> : null}
      {zBlocked && snap.outbox > 0 ? (
        <p role="status">
          {tr("shift.outboxBlock")}{" "}
          <Button kind="secondary" className="min-h-8" onClick={onOutbox}>
            {tr("shell.devices.outbox")}
          </Button>
        </p>
      ) : null}
      {shift.status !== "OPEN" ? (
        <Card className="flex max-w-md flex-col gap-3 p-4">
          <p>{tr("shift.none")}</p>
          <Field label={tr("shift.opening")}>
            <Input pos aria-label={tr("shift.opening")} value={opening} onChange={(e) => setOpening(e.target.value)} />
          </Field>
          <Button
            kind="primary"
            disabled={!canOpen || blocked}
            title={!canOpen ? tr("shift.noOpenRight") : blocked ? tr("shift.offline") : tr("shift.open")}
            onClick={() => void run(() => api.openCashShift(Number(opening) || 0))}
          >
            {tr("shift.open")}
          </Button>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            {tiles.map(([label, value]) => (
              <Card key={label} className="p-3">
                <p className="text-[11px] text-[#7F8C8D]">{label}</p>
                <p className="text-base font-semibold tabular-nums">{Number(value).toFixed(2)}</p>
              </Card>
            ))}
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
          <div className="flex flex-col gap-3">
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
          </div>
          <div className="flex flex-col gap-3">
          <Card className="grid gap-3 p-4">
            <Field label={tr("shift.amount")}>
              <Input pos aria-label={tr("shift.amount")} value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label={tr("shift.note")}>
              <Input pos aria-label={tr("shift.note")} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Button kind="secondary" disabled={!canClose || blocked} title={!canClose ? tr("shift.noCloseRight") : tr("shift.cashIn")} onClick={() => void run(() => api.cashMove("IN", Number(amount) || 0, note))}>
                {tr("shift.cashIn")}
              </Button>
              <Button kind="secondary" disabled={!canClose || blocked} title={!canClose ? tr("shift.noCloseRight") : tr("shift.cashOut")} onClick={() => void run(() => api.cashMove("OUT", Number(amount) || 0, note))}>
                {tr("shift.cashOut")}
              </Button>
              <Button kind="secondary" disabled={blocked} title={blocked ? tr("shift.offline") : tr("shift.xReport")} onClick={() => void run(async () => { await api.printXReport(false); })}>
                {tr("shift.xReport")}
              </Button>
            </div>
            <Field label={tr("shift.counted")}>
              <Input pos aria-label={tr("shift.counted")} value={counted} onChange={(e) => setCounted(e.target.value)} />
            </Field>
            <Button
              kind="primary"
              disabled={!canClose || zBlocked}
              title={!canClose ? tr("shift.noCloseRight") : zBlocked ? (snap.outbox > 0 ? tr("shift.outboxBlock") : tr("shift.offline")) : tr("shift.zReport")}
              onClick={() => void run(async () => { await api.closeCashShift(Number(counted) || 0); })}
            >
              {tr("shift.zReport")}
            </Button>
          </Card>
          <Card className="grid gap-3 p-4">
            <p>{`${tr("shift.reconcile")}: ${shift.reconcileMode}`}</p>
            <Field label={tr("shift.terminalTotal")}>
              <Input pos aria-label={tr("shift.terminalTotal")} value={terminal} onChange={(e) => setTerminal(e.target.value)} />
            </Field>
            {shift.reconcileMode === "PER_SLIP" ? (
              <div>
                <p>{tr("shift.perSlip")}</p>
                <Field label={tr("shift.slipCount")}>
                  <Input pos aria-label={tr("shift.slipCount")} value={slipCount} onChange={(e) => setSlipCount(e.target.value)} />
                </Field>
                <List>
                  {shift.cardSlips.map((slip) => (
                    <ListItem key={slip.id}>{`${slip.amountAzn.toFixed(2)} ${slip.operationRef || tr("shift.optionalRef")}`}</ListItem>
                  ))}
                </List>
              </div>
            ) : (
              <p>{tr("shift.dailyTotal")}</p>
            )}
            <Button kind="secondary" disabled={!canClose || blocked} onClick={() => void run(() => api.saveCardSettlement(Number(terminal) || 0, Number(slipCount) || 0, "[]"))}>
              {tr("shift.saveSettlement")}
            </Button>
          </Card>
          {manager ? (
            <Card className="grid gap-3 p-4">
              <h3 className="text-base font-semibold">{tr("shift.dayClose")}</h3>
              <Field label={tr("shift.witnessOpen")}>
                <Input pos aria-label={tr("shift.witnessOpen")} value={witnessOpen} onChange={(e) => setWitnessOpen(e.target.value)} />
              </Field>
              <Field label={tr("shift.witnessCount")}>
                <Input pos aria-label={tr("shift.witnessCount")} value={witnessCount} onChange={(e) => setWitnessCount(e.target.value)} />
              </Field>
              <Field label={tr("shift.chief")}>
                <Input pos aria-label={tr("shift.chief")} value={chief} onChange={(e) => setChief(e.target.value)} />
              </Field>
              <Field label={tr("shift.accountant")}>
                <Input pos aria-label={tr("shift.accountant")} value={accountant} onChange={(e) => setAccountant(e.target.value)} />
              </Field>
              <Button
                kind="primary"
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
              </Button>
            </Card>
          ) : (
            <p>{tr("shift.managerOnly")}</p>
          )}
          </div>
          </div>
        </>
      )}
      {message ? <p role="alert">{message}</p> : null}
    </div>
  );
}

function Slice({ title, rows }: { title: string; rows: { name: string; total: number }[] }) {
  if (rows.length === 0) return null;
  return (
    <section>
      <h3 className="font-semibold">{title}</h3>
      <List>
        {rows.map((row) => (
          <ListItem key={row.name}>{`${row.name}: ${row.total.toFixed(2)}`}</ListItem>
        ))}
      </List>
    </section>
  );
}
